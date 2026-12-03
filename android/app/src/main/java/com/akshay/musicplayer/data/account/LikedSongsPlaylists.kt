package com.akshay.musicplayer.data.account

import android.content.Context
import com.akshay.musicplayer.data.db.OnlinePlaylistDao
import com.akshay.musicplayer.data.db.OnlinePlaylistTrackEntity
import com.akshay.musicplayer.domain.models.TrackEntity

/**
 * A playlist called "Liked Songs" (what Spotify calls your likes) is your likes: every song in it
 * is liked in Nuclear when it is imported, and once for playlists imported before this existed.
 * After that, unliking a song is left alone.
 */
object LikedSongsPlaylists {
    private val LIKED_NAMES = setOf("liked songs", "liked tracks")
    private const val PREFS = "liked_songs_playlists"
    private const val HANDLED = "handled_playlist_ids"

    fun isLikedSongs(name: String): Boolean = name.trim().lowercase() in LIKED_NAMES

    fun OnlinePlaylistTrackEntity.toTrackEntity() = TrackEntity(
        id = trackId,
        title = title,
        artist = artist,
        album = "",
        duration = duration,
        albumId = 0L,
        filePath = filePath,
        artworkUrl = artworkUrl
    )

    private fun handled(context: Context): Set<String> =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getStringSet(HANDLED, emptySet()).orEmpty()

    private fun markHandled(context: Context, playlistId: Long) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        prefs.edit().putStringSet(HANDLED, handled(context) + playlistId.toString()).apply()
    }

    suspend fun likeSongsOf(context: Context, playlistId: Long, name: String, tracks: List<TrackEntity>) {
        if (!isLikedSongs(name)) return
        AccountRepository.get(context).addFavorites(tracks)
        markHandled(context, playlistId)
    }

    suspend fun likeSongsFromEarlierImports(context: Context, dao: OnlinePlaylistDao) {
        val done = handled(context)
        dao.getAllOnlinePlaylistsSync()
            .filter { isLikedSongs(it.name) && it.id.toString() !in done }
            .forEach { playlist ->
                val tracks = dao.getOnlinePlaylistTracksSync(playlist.id)
                    .sortedBy { it.orderIndex }
                    .map { it.toTrackEntity() }
                likeSongsOf(context, playlist.id, playlist.name, tracks)
            }
    }
}
