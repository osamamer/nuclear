package com.akshay.musicplayer.data.remote

import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.text.Normalizer
import java.text.NumberFormat
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * Spotify play counts for the songs on an artist or album page, read from the Spotify web
 * player's own API with an anonymous token (the same way the desktop Spotify plugin does).
 * Results are keyed by a normalised song title; look them up with [countFor].
 */
object SpotifyPlayCounts {
    private const val TAG = "SpotifyPlayCounts"
    private const val USER_AGENT =
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    private const val ORIGIN = "https://open.spotify.com"
    private const val PATHFINDER_URL = "https://api-partner.spotify.com/pathfinder/v2/query"
    private const val REMOTE_SECRETS_URL =
        "https://raw.githubusercontent.com/xyloflake/spot-secrets-go/refs/heads/main/secrets/secretDict.json"
    private const val MAX_FALLBACK_SEARCHES = 12

    private val SECRETS = listOf(
        61 to ",7/*F(\"rLJ2oxaKL^f+E1xvP@N",
        60 to "OmE{ZA.J^\":0FG\\Uz?[@WW",
        59 to "{iOFn;4}<1PFYKPV?5{%u14]M>/V0hDH"
    )

    private val HASHES = mapOf(
        "searchArtists" to "0e6f9020a66fe15b93b3bb5c7e6484d1d8cb3775963996eaede72bac4d97e909",
        "searchAlbums" to "a71d2c993fc98e1c880093738a55a38b57e69cc4ce5a8c113e6c5920f9513ee2",
        "searchTracks" to "bc1ca2fcd0ba1013a0fc88e6cc4f190af501851e3dafd3e1ef85840297694428",
        "queryArtistOverview" to "1ac33ddab5d39a3a9c27802774e6d78b9405cc188c6f75aed007df2a32737c72",
        "getAlbum" to "97dd13a1f28c80d66115a13697a7ffd94fe3bebdb94da42159456e1d82bfee76"
    )

    private val http = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .build()

    private val tokenLock = Any()
    private var token: String? = null
    private var tokenExpiresAt = 0L
    private val failedSecretVersions = mutableSetOf<Int>()

    private val artistCache = ConcurrentHashMap<String, Map<String, Long>>()
    private val albumCache = ConcurrentHashMap<String, Map<String, Long>>()
    private val albumTrackCache = ConcurrentHashMap<String, Map<String, Long>>()

    private val fullFormat: NumberFormat = NumberFormat.getIntegerInstance(Locale.US)

    /** Full count with separators, e.g. 3,294,899,966. */
    fun formatFull(count: Long): String = fullFormat.format(count)

    /** Short count, e.g. 3.3B, 389M, 12K. */
    fun formatShort(count: Long): String {
        fun scaled(value: Double, suffix: String): String {
            val text = if (value < 10) String.format(Locale.US, "%.1f", value) else value.toLong().toString()
            return text.removeSuffix(".0") + suffix
        }
        return when {
            count >= 1_000_000_000 -> scaled(count / 1_000_000_000.0, "B")
            count >= 1_000_000 -> scaled(count / 1_000_000.0, "M")
            count >= 1_000 -> scaled(count / 1_000.0, "K")
            else -> count.toString()
        }
    }

    fun countFor(counts: Map<String, Long>, title: String): Long? {
        if (counts.isEmpty()) return null
        val key = titleKey(title)
        counts[key]?.let { return it }
        return counts.entries.firstOrNull { (candidate, _) ->
            candidate.length >= 4 && key.length >= 4 && (candidate.startsWith(key) || key.startsWith(candidate))
        }?.value
    }

    /** Counts for an artist's songs: their Spotify top tracks, plus a search for each other title asked about. */
    suspend fun forArtist(artistName: String, titles: List<String>): Map<String, Long> = withContext(Dispatchers.IO) {
        val cacheKey = nameKey(artistName)
        val known = artistCache[cacheKey] ?: runCatching { artistTopTracks(artistName) }
            .onFailure { Log.w(TAG, "Top tracks for $artistName failed: ${it.message}") }
            .getOrDefault(emptyMap())
            .also { if (it.isNotEmpty()) artistCache[cacheKey] = it }

        val missing = titles.filter { countFor(known, it) == null }.take(MAX_FALLBACK_SEARCHES)
        if (missing.isEmpty()) return@withContext known

        val found = coroutineScope {
            missing.map { title -> async { title to runCatching { searchTrackCount(title, artistName) }.getOrNull() } }
                .awaitAll()
        }
        val merged = known + found.mapNotNull { (title, count) -> count?.let { titleKey(title) to it } }
        artistCache[cacheKey] = merged
        merged
    }

    /** Counts for every song on the Spotify album that matches this title and artist. */
    suspend fun forAlbum(albumTitle: String, artistName: String): Map<String, Long> = withContext(Dispatchers.IO) {
        val cacheKey = "${nameKey(albumTitle)}|${nameKey(artistName)}"
        albumCache[cacheKey]?.let { return@withContext it }
        val counts = runCatching { albumCounts(albumTitle, artistName) }
            .onFailure { Log.w(TAG, "Album $albumTitle failed: ${it.message}") }
            .getOrDefault(emptyMap())
        if (counts.isNotEmpty()) albumCache[cacheKey] = counts
        counts
    }

    private fun artistTopTracks(artistName: String): Map<String, Long> {
        val items = query("searchArtists", searchVariables(artistName))
            .path("data", "searchV2", "artists").optJSONArray("items") ?: return emptyMap()
        val artists = items.objects().mapNotNull { it.optJSONObject("data") }
        val target = nameKey(artistName)
        val artist = artists.firstOrNull { nameKey(it.path("profile").optString("name")) == target }
            ?: return emptyMap()
        val overview = query("queryArtistOverview", JSONObject().put("uri", artist.optString("uri")).put("locale", ""))
        val topTracks = overview.path("data", "artistUnion", "discography", "topTracks").optJSONArray("items")
            ?: return emptyMap()
        return topTracks.objects().mapNotNull { item ->
            val track = item.optJSONObject("track") ?: return@mapNotNull null
            playcount(track)?.let { titleKey(track.optString("name")) to it }
        }.toMap()
    }

    private fun albumCounts(albumTitle: String, artistName: String): Map<String, Long> {
        val items = query("searchAlbums", searchVariables("$albumTitle $artistName"))
            .path("data", "searchV2", "albumsV2").optJSONArray("items") ?: return emptyMap()
        val albums = items.objects().filter { it.optString("__typename") == "AlbumResponseWrapper" }
            .mapNotNull { it.optJSONObject("data") }
        val titleTarget = titleKey(albumTitle)
        val artistTarget = nameKey(artistName)
        val album = albums.firstOrNull { album ->
            titleKey(album.optString("name")) == titleTarget && artistNames(album).any { artistTarget.contains(it) || it.contains(artistTarget) }
        } ?: return emptyMap()
        return albumTracks(album.optString("uri"))
    }

    private fun albumTracks(albumUri: String): Map<String, Long> {
        albumTrackCache[albumUri]?.let { return it }
        val album = query("getAlbum", JSONObject().put("uri", albumUri).put("locale", "").put("offset", 0).put("limit", 50))
        val tracks = album.path("data", "albumUnion", "tracksV2").optJSONArray("items") ?: return emptyMap()
        val counts = tracks.objects().mapNotNull { item ->
            val track = item.optJSONObject("track") ?: return@mapNotNull null
            playcount(track)?.let { titleKey(track.optString("name")) to it }
        }.toMap()
        albumTrackCache[albumUri] = counts
        return counts
    }

    private fun searchTrackCount(title: String, artistName: String): Long? {
        val items = query("searchTracks", searchVariables("$title $artistName"))
            .path("data", "searchV2", "tracksV2").optJSONArray("items") ?: return null
        val key = titleKey(title)
        val artistTarget = nameKey(artistName)
        val track = items.objects().mapNotNull { it.path("item", "data").takeIf { data -> data.has("name") } }
            .firstOrNull { track ->
                val candidate = titleKey(track.optString("name"))
                (candidate == key || candidate.startsWith(key) || key.startsWith(candidate)) &&
                    artistNames(track).any { it == artistTarget }
            } ?: return null
        playcount(track)?.let { return it }
        val albumUri = track.path("albumOfTrack").optString("uri").takeIf { it.isNotBlank() } ?: return null
        return countFor(albumTracks(albumUri), track.optString("name"))
    }

    private fun artistNames(item: JSONObject): List<String> =
        item.path("artists").optJSONArray("items")?.objects()
            ?.map { nameKey(it.path("profile").optString("name")) }
            .orEmpty()

    private fun playcount(track: JSONObject): Long? =
        track.optString("playcount").takeIf { it.isNotBlank() && it.all(Char::isDigit) }?.toLongOrNull()

    private fun searchVariables(term: String) = JSONObject()
        .put("searchTerm", term)
        .put("limit", 10)
        .put("offset", 0)
        .put("numberOfTopResults", 10)
        .put("includeAudiobooks", false)
        .put("includeArtistHasConcertsField", false)
        .put("includePreReleases", false)

    private fun query(operation: String, variables: JSONObject): JSONObject {
        val body = JSONObject()
            .put("operationName", operation)
            .put("variables", variables)
            .put("extensions", JSONObject().put("persistedQuery", JSONObject().put("version", 1).put("sha256Hash", HASHES.getValue(operation))))
            .toString()
        val first = post(body, accessToken())
        if (first.first != 401) return first.second
        return post(body, accessToken(refresh = true)).second
    }

    private fun post(body: String, accessToken: String): Pair<Int, JSONObject> {
        val request = Request.Builder()
            .url(PATHFINDER_URL)
            .browserHeaders()
            .header("Authorization", "Bearer $accessToken")
            .post(body.toRequestBody("application/json".toMediaType()))
            .build()
        http.newCall(request).execute().use { response ->
            val text = response.body?.string().orEmpty()
            if (response.code == 401) return 401 to JSONObject()
            check(response.isSuccessful) { "Pathfinder HTTP ${response.code}" }
            return response.code to JSONObject(text)
        }
    }

    private fun accessToken(refresh: Boolean = false): String = synchronized(tokenLock) {
        val current = token
        if (!refresh && current != null && System.currentTimeMillis() < tokenExpiresAt) current else fetchToken()
    }

    private fun fetchToken(): String {
        val serverTime = getJson("$ORIGIN/api/server-time").optLong("serverTime")
        val candidates = SECRETS.filter { it.first !in failedSecretVersions }.map { (version, secret) ->
            version to decodeSecret(secret.map { it.code })
        }.ifEmpty { remoteSecrets() }
        for ((version, key) in candidates) {
            val now = System.currentTimeMillis() / 1000
            val url = "$ORIGIN/api/token?reason=init&productType=web-player" +
                "&totp=${totp(key, now, 30)}&totpVer=$version&totpServer=${totp(key, serverTime, 900)}"
            val result = runCatching { getJson(url) }.getOrNull()
            val accessToken = result?.optString("accessToken")?.takeIf { it.isNotBlank() }
            if (accessToken != null) {
                token = accessToken
                tokenExpiresAt = result.optLong("accessTokenExpirationTimestampMs", System.currentTimeMillis() + 30 * 60_000)
                return accessToken
            }
            failedSecretVersions += version
        }
        error("No Spotify token")
    }

    private fun remoteSecrets(): List<Pair<Int, ByteArray>> {
        val request = Request.Builder().url(REMOTE_SECRETS_URL).build()
        val json = http.newCall(request).execute().use { JSONObject(it.body?.string().orEmpty()) }
        return json.keys().asSequence()
            .mapNotNull { version -> version.toIntOrNull()?.let { it to json.getJSONArray(version) } }
            .sortedByDescending { it.first }
            .map { (version, values) -> version to decodeSecret((0 until values.length()).map { values.getInt(it) }) }
            .toList()
    }

    private fun decodeSecret(codes: List<Int>): ByteArray =
        codes.mapIndexed { index, code -> code xor ((index % 33) + 9) }.joinToString("").toByteArray(Charsets.UTF_8)

    private fun totp(key: ByteArray, timeSec: Long, period: Int): String {
        val counter = timeSec / period
        val message = ByteArray(8) { index -> (counter ushr (8 * (7 - index))).toByte() }
        val mac = Mac.getInstance("HmacSHA1").apply { init(SecretKeySpec(key, "HmacSHA1")) }
        val digest = mac.doFinal(message)
        val offset = digest.last().toInt() and 0x0f
        val truncated = ((digest[offset].toInt() and 0x7f) shl 24) or
            ((digest[offset + 1].toInt() and 0xff) shl 16) or
            ((digest[offset + 2].toInt() and 0xff) shl 8) or
            (digest[offset + 3].toInt() and 0xff)
        return (truncated % 1_000_000).toString().padStart(6, '0')
    }

    private fun getJson(url: String): JSONObject {
        val request = Request.Builder().url(url).browserHeaders().get().build()
        http.newCall(request).execute().use { response ->
            check(response.isSuccessful) { "HTTP ${response.code}" }
            return JSONObject(response.body?.string().orEmpty())
        }
    }

    private fun Request.Builder.browserHeaders() = this
        .header("User-Agent", USER_AGENT)
        .header("Accept", "application/json")
        .header("Accept-Language", "en-US,en;q=0.9")
        .header("Origin", ORIGIN)
        .header("Referer", "$ORIGIN/")

    private fun JSONObject.path(vararg keys: String): JSONObject =
        keys.fold(this) { node, key -> node.optJSONObject(key) ?: JSONObject() }

    private fun JSONArray.objects(): List<JSONObject> = (0 until length()).mapNotNull { optJSONObject(it) }

    private fun fold(text: String): String =
        Normalizer.normalize(text, Normalizer.Form.NFD).replace(Regex("\\p{M}+"), "").lowercase(Locale.ROOT)

    private fun nameKey(name: String): String = fold(name).replace(Regex("[^\\p{L}\\p{N}]+"), "")

    internal fun titleKey(title: String): String = fold(title)
        .replace(Regex("\\s*[(\\[][^)\\]]*[)\\]]"), "")
        .replace(Regex("\\s+-\\s+.*$"), "")
        .replace(Regex("\\s+(feat\\.?|ft\\.?|featuring)\\s.*$"), "")
        .replace(Regex("[^\\p{L}\\p{N}]+"), "")
}
