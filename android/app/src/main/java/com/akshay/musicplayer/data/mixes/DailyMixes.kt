package com.akshay.musicplayer.data.mixes

import android.content.Context
import com.akshay.musicplayer.data.TrackVersionStore
import com.akshay.musicplayer.data.account.AccountRepository
import com.akshay.musicplayer.data.account.LikedSongsPlaylists.toTrackEntity
import com.akshay.musicplayer.data.account.SyncText
import com.akshay.musicplayer.data.db.AppDatabase
import com.akshay.musicplayer.data.remote.OnlineMusicRepository
import com.akshay.musicplayer.domain.models.TrackEntity
import com.squareup.moshi.Moshi
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.io.File
import java.time.LocalDate
import kotlin.random.Random

data class MixTrack(
    val id: Long,
    val title: String,
    val artist: String,
    val filePath: String,
    val artworkUrl: String?,
    val duration: Long
) {
    fun toTrackEntity() = TrackEntity(
        id = id,
        title = title,
        artist = artist,
        album = "",
        duration = duration,
        albumId = 0L,
        filePath = filePath,
        artworkUrl = artworkUrl
    )

    companion object {
        fun of(track: TrackEntity) =
            MixTrack(track.id, track.title, track.artist, track.filePath, track.artworkUrl, track.duration)
    }
}

data class DailyMix(
    val id: String,
    val artists: List<String>,
    val tracks: List<MixTrack>,
    val newCount: Int
) {
    val entities: List<TrackEntity> get() = tracks.map { it.toTrackEntity() }
}

data class CachedMixes(val day: String, val mixes: List<DailyMix>)

/**
 * Up to four mixes a day. Each starts from an artist you have many songs by, adds your songs by
 * artists YouTube Music plays alongside them, and mixes in songs from that radio you don't have yet.
 */
class DailyMixes(private val context: Context, private val online: OnlineMusicRepository) {
    private val file = File(context.filesDir, "daily-mixes-v3.json")
    private val adapter by lazy {
        Moshi.Builder().addLast(KotlinJsonAdapterFactory()).build()
        .adapter(CachedMixes::class.java)
    }

    private fun today() = LocalDate.now().toString()

    fun cachedForToday(): List<DailyMix>? = runCatching {
        if (!file.exists()) return null
        adapter.fromJson(file.readText())?.takeIf { it.day == today() }?.mixes
    }.getOrNull()

    suspend fun build(): List<DailyMix> = withContext(Dispatchers.IO) {
        val account = AccountRepository.get(context)
        val dao = AppDatabase.getDatabase(context).onlinePlaylistDao()
        val playlistSongs = dao.getAllOnlinePlaylistsSync().flatMap { playlist ->
            dao.getOnlinePlaylistTracksSync(playlist.id).map { it.toTrackEntity() }
        }
        val favorites = runCatching { account.favoriteTracks.first().map { it.track } }.getOrDefault(emptyList())
        val library = playlistSongs + favorites
        val choices = runCatching { account.preferences.first() }.getOrDefault(emptyList())
        val blockedArtists = choices.filter { it.title == null && it.preference == "never" }
            .map { SyncText.normalizeName(it.artist) }.toSet()
        val known = (library.map(TrackVersionStore::keyOf) + choices.mapNotNull { it.songKey }).toMutableSet()

        val byArtist = MixEngine.groupByArtist(library)
        val random = Random(today().hashCode())
        val anchors = MixEngine.pickAnchors(byArtist, MIX_COUNT, random)

        val mixes = anchors.mapNotNull { anchor ->
            val anchorSongs = byArtist[anchor].orEmpty()
            val seed = anchorSongs.random(random)
            val radio = withTimeoutOrNull(RADIO_TIMEOUT_MS) {
                runCatching { online.getRelatedRecommendations(seed) }.getOrDefault(emptyList())
            }.orEmpty()
            val radioArtists = radio.map(MixEngine::primaryArtistKey).toSet() - anchor
            val ownOthers = radioArtists.flatMap { byArtist[it].orEmpty() }
            val fresh = MixEngine.freshOnly(radio, known, blockedArtists).take(NEW_PER_MIX)
            known += fresh.map(TrackVersionStore::keyOf)
            val ownCount = maxOf(fresh.size, MIN_OWN_PER_MIX).coerceAtMost(OWN_PER_MIX)
            val own = (anchorSongs.shuffled(random).take((ownCount + 1) / 2) +
                ownOthers.shuffled(random).take(ownCount / 2)).shuffled(random)
            val woven = MixEngine.weave(own, fresh, 1)
            if (woven.isEmpty()) return@mapNotNull null
            val artistNames = (listOf(seed.artist) + ownOthers.map { it.artist })
                .map { it.split(",").first().trim() }
                .distinctBy(SyncText::normalizeName)
                .take(3)
            DailyMix("mix-$anchor", artistNames, woven.map(MixTrack::of), fresh.size)
        }

        runCatching { file.writeText(adapter.toJson(CachedMixes(today(), mixes))) }
        mixes
    }

    companion object {
        const val MIX_COUNT = 4
        private const val OWN_PER_MIX = 14
        private const val NEW_PER_MIX = 14
        private const val MIN_OWN_PER_MIX = 6
        private const val RADIO_TIMEOUT_MS = 20_000L
    }
}
