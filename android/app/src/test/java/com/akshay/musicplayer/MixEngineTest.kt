package com.akshay.musicplayer

import com.akshay.musicplayer.data.TrackVersionStore
import com.akshay.musicplayer.data.account.LikedSongsPlaylists
import com.akshay.musicplayer.data.mixes.MixEngine
import com.akshay.musicplayer.domain.models.TrackEntity
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

class MixEngineTest {
    private fun track(title: String, artist: String = "Portishead", id: Long = title.hashCode().toLong()) =
        TrackEntity(id, title, artist, "", 0, 0, "online:$title")

    @Test
    fun `weave puts one new song after every two of yours and keeps leftovers at the end`() {
        val own = listOf(track("A"), track("B"), track("C"), track("D"), track("E"))
        val new = listOf(track("X"), track("Y"), track("Z"))
        val woven = MixEngine.weave(own, new, ownBetween = 2).map { it.title }
        assertEquals(listOf("A", "B", "X", "C", "D", "Y", "E", "Z"), woven)
    }

    @Test
    fun `smart shuffle picks land after every third song of the queue`() {
        assertEquals(listOf(3, 7, 11), MixEngine.smartShufflePositions(ownCount = 10, count = 5))
        assertEquals(emptyList<Int>(), MixEngine.smartShufflePositions(ownCount = 2, count = 5))
    }

    @Test
    fun `fresh songs skip what you know, duplicates and blocked artists`() {
        val known = setOf(TrackVersionStore.keyOf(track("Roads")))
        val candidates = listOf(
            track("Roads"),
            track("Glory Box", id = 1),
            track("Glory Box", id = 2),
            track("Teardrop", artist = "Massive Attack"),
        )
        val fresh = MixEngine.freshOnly(candidates, known, blockedArtists = setOf("massive attack"))
        assertEquals(listOf("Glory Box"), fresh.map { it.title })
    }

    @Test
    fun `anchors are distinct artists from the library and stable for the same seed`() {
        val library = listOf(
            track("Roads"), track("Sour Times"),
            track("Teardrop", artist = "Massive Attack"),
            track("Unfinished Sympathy", artist = "Massive Attack"),
            track("Hide and Seek", artist = "Imogen Heap"),
            track("Recording 12", artist = "Unknown Artist"),
        )
        val byArtist = MixEngine.groupByArtist(library)
        val first = MixEngine.pickAnchors(byArtist, 2, Random(7))
        val second = MixEngine.pickAnchors(byArtist, 2, Random(7))
        assertEquals(first, second)
        assertEquals(2, first.toSet().size)
        assertTrue(first.all { it in byArtist.keys })
        assertEquals(3, MixEngine.pickAnchors(byArtist, 10, Random(1)).size)
    }

    @Test
    fun `liked songs playlists are recognised by name`() {
        assertTrue(LikedSongsPlaylists.isLikedSongs("Liked Songs"))
        assertTrue(LikedSongsPlaylists.isLikedSongs("  liked tracks "))
        assertFalse(LikedSongsPlaylists.isLikedSongs("Songs I liked in 2019"))
    }
}
