package com.akshay.musicplayer.ui.viewmodel.managers

import android.content.SharedPreferences
import com.akshay.musicplayer.data.remote.OnlineMusicRepository
import com.akshay.musicplayer.data.remote.innertube.InnerTubeArtist
import com.akshay.musicplayer.data.remote.innertube.InnerTubeClient
import com.akshay.musicplayer.data.remote.innertube.InnerTubePlaylist
import com.akshay.musicplayer.domain.models.TrackEntity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import org.json.JSONArray

enum class SearchCategory(val label: String) {
    ALL("All"),
    SONGS("Songs"),
    ARTISTS("Artists"),
    ALBUMS("Albums"),
    PLAYLISTS("Playlists")
}

class SearchManager(
    private val onlineRepository: OnlineMusicRepository,
    private val coroutineScope: CoroutineScope,
    private val sharedPreferences: SharedPreferences,
    private val getCurrentTracks: () -> List<TrackEntity>
) {
    private val _searchQuery = MutableStateFlow("")
    val searchQuery: StateFlow<String> = _searchQuery.asStateFlow()

    private val _searchCategory = MutableStateFlow(SearchCategory.ALL)
    val searchCategory: StateFlow<SearchCategory> = _searchCategory.asStateFlow()

    private val _isSearchingOnline = MutableStateFlow(false)
    val isSearchingOnline: StateFlow<Boolean> = _isSearchingOnline.asStateFlow()

    private val _searchResults = MutableStateFlow<List<TrackEntity>>(emptyList())
    val searchResults: StateFlow<List<TrackEntity>> = _searchResults.asStateFlow()

    private val _artistResults = MutableStateFlow<List<InnerTubeArtist>>(emptyList())
    val artistResults: StateFlow<List<InnerTubeArtist>> = _artistResults.asStateFlow()

    private val _albumResults = MutableStateFlow<List<InnerTubePlaylist>>(emptyList())
    val albumResults: StateFlow<List<InnerTubePlaylist>> = _albumResults.asStateFlow()

    private val _playlistResults = MutableStateFlow<List<InnerTubePlaylist>>(emptyList())
    val playlistResults: StateFlow<List<InnerTubePlaylist>> = _playlistResults.asStateFlow()

    private val _searchHistory = MutableStateFlow(loadHistory())
    val searchHistory: StateFlow<List<String>> = _searchHistory.asStateFlow()

    private data class CachedResult(
        val tracks: List<TrackEntity> = emptyList(),
        val artists: List<InnerTubeArtist> = emptyList(),
        val albums: List<InnerTubePlaylist> = emptyList(),
        val playlists: List<InnerTubePlaylist> = emptyList()
    )

    private val searchCache = HashMap<String, CachedResult>()
    private var searchJob: Job? = null

    fun setSearchCategory(category: SearchCategory) {
        if (_searchCategory.value == category) return
        _searchCategory.value = category
        triggerSearch(_searchQuery.value, category)
    }

    fun setSearchQuery(query: String) {
        _searchQuery.value = query
        triggerSearch(query, _searchCategory.value)
    }

    fun resetSearch() {
        _searchCategory.value = SearchCategory.ALL
        setSearchQuery("")
    }

    fun rememberSearch(query: String = _searchQuery.value) {
        val trimmed = query.trim()
        if (trimmed.isEmpty()) return
        val updated = (listOf(trimmed) + _searchHistory.value.filterNot { it.equals(trimmed, ignoreCase = true) })
            .take(MAX_HISTORY)
        _searchHistory.value = updated
        saveHistory(updated)
    }

    fun forgetSearch(query: String) {
        val updated = _searchHistory.value.filterNot { it == query }
        _searchHistory.value = updated
        saveHistory(updated)
    }

    fun clearSearchHistory() {
        _searchHistory.value = emptyList()
        saveHistory(emptyList())
    }

    private fun loadHistory(): List<String> {
        val raw = sharedPreferences.getString(HISTORY_KEY, null) ?: return emptyList()
        return runCatching {
            val array = JSONArray(raw)
            List(array.length()) { index -> array.optString(index) }.filter { it.isNotBlank() }
        }.getOrDefault(emptyList())
    }

    private fun saveHistory(history: List<String>) {
        sharedPreferences.edit().putString(HISTORY_KEY, JSONArray(history).toString()).apply()
    }

    private fun publish(result: CachedResult) {
        _searchResults.value = result.tracks
        _artistResults.value = result.artists
        _albumResults.value = result.albums
        _playlistResults.value = result.playlists
    }

    private fun triggerSearch(query: String, category: SearchCategory) {
        searchJob?.cancel()
        val trimmed = query.trim()
        val normalized = trimmed.lowercase()
        if (normalized.isEmpty()) {
            _isSearchingOnline.value = false
            publish(CachedResult())
            return
        }

        val cacheKey = "$normalized#${category.name}"
        val cached = searchCache[cacheKey]
        if (cached != null) {
            publish(cached)
            _isSearchingOnline.value = false
            return
        }

        val localMatches = if (category == SearchCategory.ALL || category == SearchCategory.SONGS) {
            getCurrentTracks().filter { OnlineMusicRepository.isQueryMatch(it.title, it.artist, normalized) }
        } else {
            emptyList()
        }
        if (category == SearchCategory.ALL) {
            publish(CachedResult(tracks = localMatches))
        }
        _isSearchingOnline.value = true

        searchJob = coroutineScope.launch {
            delay(250)
            try {
                val result = when (category) {
                    SearchCategory.ARTISTS -> CachedResult(artists = onlineRepository.searchArtists(trimmed))
                    SearchCategory.ALBUMS -> CachedResult(albums = onlineRepository.searchAlbums(trimmed))
                    SearchCategory.PLAYLISTS -> CachedResult(
                        playlists = onlineRepository.searchPlaylists(trimmed, InnerTubeClient.PLAYLIST_SEARCH_FILTER)
                    )
                    SearchCategory.SONGS -> CachedResult(tracks = mergeTracks(localMatches, searchTracks(trimmed)))
                    SearchCategory.ALL -> {
                        val tracks = async { searchTracks(trimmed) }
                        val artists = async { onlineRepository.searchArtists(trimmed) }
                        val albums = async { onlineRepository.searchAlbums(trimmed) }
                        val playlists = async {
                            onlineRepository.searchPlaylists(trimmed, InnerTubeClient.PLAYLIST_SEARCH_FILTER)
                        }
                        CachedResult(
                            tracks = mergeTracks(localMatches, tracks.await()),
                            artists = artists.await(),
                            albums = albums.await(),
                            playlists = playlists.await()
                        )
                    }
                }
                publish(result)
                searchCache[cacheKey] = result
            } catch (e: Exception) {
                if (e is kotlinx.coroutines.CancellationException) throw e
                e.printStackTrace()
            } finally {
                _isSearchingOnline.value = false
            }
        }
    }

    private suspend fun searchTracks(query: String): List<TrackEntity> =
        OnlineMusicRepository.rankTracks(onlineRepository.searchOnlineTracks(query, "All"), query)

    private fun mergeTracks(local: List<TrackEntity>, online: List<TrackEntity>): List<TrackEntity> {
        val localIds = local.map { it.id }.toSet()
        return local + online.filter { it.id !in localIds }
    }

    fun getSearchResults(): List<TrackEntity> = _searchResults.value

    private companion object {
        const val HISTORY_KEY = "search_history"
        const val MAX_HISTORY = 15
    }
}
