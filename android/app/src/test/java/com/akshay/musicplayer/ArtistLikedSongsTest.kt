package com.akshay.musicplayer

import com.akshay.musicplayer.data.account.ArtistLikedSongs
import com.akshay.musicplayer.domain.models.TrackEntity
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ArtistLikedSongsTest {
    private fun track(title: String, artist: String, artistBrowseId: String? = null) =
        TrackEntity(1L, title, artist, "", 0L, 0L, "online:$title", artistBrowseId = artistBrowseId)

    @Test
    fun `matches the artist name ignoring case and spacing`() {
        val favorites = listOf(track("Hey Jude", "the  beatles"), track("Other", "Someone"))
        assertEquals(listOf("Hey Jude"), ArtistLikedSongs.of(favorites, "UC1", "The Beatles").map { it.title })
    }

    @Test
    fun `matches a credited artist among several`() {
        val favorites = listOf(track("Duet", "Someone, The Beatles"))
        assertEquals(1, ArtistLikedSongs.of(favorites, "UC1", "The Beatles").size)
    }

    @Test
    fun `matches by artist id when the name is spelled differently`() {
        val favorites = listOf(track("Come Together", "Fab Four", artistBrowseId = "UC1"))
        assertEquals(1, ArtistLikedSongs.of(favorites, "UC1", "The Beatles").size)
    }

    @Test
    fun `finds nothing when no liked song matches`() {
        assertTrue(ArtistLikedSongs.of(listOf(track("Other", "Someone")), "UC1", "The Beatles").isEmpty())
    }
}
