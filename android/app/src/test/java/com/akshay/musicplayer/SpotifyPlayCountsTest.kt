package com.akshay.musicplayer

import com.akshay.musicplayer.data.remote.SpotifyPlayCounts
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SpotifyPlayCountsTest {
    private val counts = mapOf(
        SpotifyPlayCounts.titleKey("Creep") to 3_294_899_966L,
        SpotifyPlayCounts.titleKey("Everything In Its Right Place") to 301_442_019L,
        SpotifyPlayCounts.titleKey("Beyoncé") to 12_000L
    )

    @Test
    fun `matches titles with remaster and featuring tags`() {
        assertEquals(3_294_899_966L, SpotifyPlayCounts.countFor(counts, "Creep (Remastered 2009)"))
        assertEquals(301_442_019L, SpotifyPlayCounts.countFor(counts, "Everything in Its Right Place - 2009 Remaster"))
        assertEquals(3_294_899_966L, SpotifyPlayCounts.countFor(counts, "Creep feat. Someone"))
        assertEquals(12_000L, SpotifyPlayCounts.countFor(counts, "Beyonce"))
    }

    @Test
    fun `does not match unrelated titles`() {
        assertNull(SpotifyPlayCounts.countFor(counts, "Airbag"))
        assertNull(SpotifyPlayCounts.countFor(emptyMap(), "Creep"))
    }

    @Test
    fun `formats counts`() {
        assertEquals("3,294,899,966", SpotifyPlayCounts.formatFull(3_294_899_966L))
        assertEquals("3.3B", SpotifyPlayCounts.formatShort(3_294_899_966L))
        assertEquals("389M", SpotifyPlayCounts.formatShort(389_000_000L))
        assertEquals("1M", SpotifyPlayCounts.formatShort(1_000_000L))
        assertEquals("12K", SpotifyPlayCounts.formatShort(12_400L))
        assertEquals("950", SpotifyPlayCounts.formatShort(950L))
    }
}
