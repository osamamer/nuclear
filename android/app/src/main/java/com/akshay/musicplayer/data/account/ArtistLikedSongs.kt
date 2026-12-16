package com.akshay.musicplayer.data.account

import com.akshay.musicplayer.domain.models.TrackEntity

object ArtistLikedSongs {
    private val SEPARATORS = Regex("\\s*(?:,|&|;|\\bfeat\\.?|\\bft\\.?|\\bx\\b)\\s*", RegexOption.IGNORE_CASE)

    fun of(favorites: List<TrackEntity>, artistId: String, artistName: String): List<TrackEntity> {
        val wanted = SyncText.normalizeName(artistName)
        return favorites.filter { track ->
            (artistId.isNotBlank() && track.artistBrowseId == artistId) ||
                (wanted.isNotEmpty() && creditedNames(track.artist).any { it == wanted })
        }
    }

    private fun creditedNames(artist: String): List<String> =
        (listOf(artist) + artist.split(SEPARATORS))
            .map { SyncText.normalizeName(it) }
            .filter { it.isNotEmpty() }
}
