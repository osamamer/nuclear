package com.akshay.musicplayer

import com.akshay.musicplayer.data.account.PlayTracker
import com.akshay.musicplayer.ui.state.PlaybackState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PlayTrackerTest {
    private var nextId = 0
    private val tracker = PlayTracker { "play-${nextId++}" }
    private var clock = 0L

    private fun state(
        trackId: Long?,
        position: Long,
        playing: Boolean = true,
        buffering: Boolean = false,
        duration: Long = 200_000L
    ) = tracker.onState(PlaybackState(playing, trackId, position, duration, buffering), 1_000_000L + clock, clock)

    /** Plays [seconds] seconds, one state a second, and returns every listen that had to be saved. */
    private fun play(trackId: Long, from: Long, seconds: Int) = (1..seconds).flatMap {
        clock += 1_000L
        state(trackId, from + it * 1_000L)
    }

    @Test
    fun `a skipped song counts only the time it really played`() {
        state(1, 0)
        play(1, 0, 20)
        state(1, 20_000, playing = false)
        clock += 60_000
        state(1, 20_000)
        play(1, 20_000, 15)
        clock += 100
        val ended = state(2, 0).single()
        assertEquals(1L, ended.trackId)
        assertEquals("skipped", ended.endReason)
        assertEquals(35_100L, ended.msPlayed)
    }

    @Test
    fun `reaching the end is a finished play`() {
        state(1, 0)
        play(1, 0, 198)
        val ended = state(2, 0).single()
        assertEquals("finished", ended.endReason)
    }

    @Test
    fun `repeating a song makes a new play`() {
        state(1, 160_000)
        play(1, 160_000, 40)
        clock += 1_000
        val first = state(1, 0).single()
        assertEquals("finished", first.endReason)
        play(1, 0, 35)
        val second = state(null, 0, playing = false).single()
        assertTrue(first.id != second.id)
    }

    @Test
    fun `the ended event finishes a play once`() {
        state(1, 0)
        play(1, 0, 40)
        assertEquals("finished", tracker.onTrackEnded()?.endReason)
        assertNull(tracker.onTrackEnded())
        assertTrue(state(2, 0).isEmpty())
    }

    @Test
    fun `pausing saves progress without ending the play`() {
        state(1, 0)
        play(1, 0, 32)
        val saved = state(1, 32_000, playing = false).single()
        assertNull(saved.endReason)
        assertEquals(32_000L, saved.msPlayed)
    }

    @Test
    fun `buffering, sleeping and very short taps are not listening`() {
        state(1, 0, buffering = true)
        clock += 10_000
        state(1, 0)
        clock += 1_000
        assertTrue(state(2, 0).isEmpty())
        play(2, 0, 3)
        clock += 3_600_000
        assertTrue(state(3, 0).isEmpty())
    }

    @Test
    fun `a play is not saved before thirty seconds of listening`() {
        state(1, 0)
        assertTrue(play(1, 0, 29).isEmpty())
        assertTrue(state(2, 0).isEmpty())
    }

    @Test
    fun `a play is saved once thirty seconds have been listened to`() {
        state(1, 0)
        val saved = play(1, 0, 30).single()
        assertNull(saved.endReason)
        assertEquals(30_000L, saved.msPlayed)
    }

    @Test
    fun `seeking ahead does not count as listening`() {
        state(1, 0)
        play(1, 0, 5)
        assertTrue(state(1, 150_000).isEmpty())
        assertTrue(state(2, 0).isEmpty())
    }

    @Test
    fun `a track shorter than thirty seconds counts when it finishes`() {
        state(1, 0, duration = 20_000L)
        clock += 1_000
        (1..19).forEach {
            clock += 1_000
            state(1, it * 1_000L, duration = 20_000L)
        }
        assertEquals("finished", tracker.onTrackEnded()?.endReason)
    }

    @Test
    fun `a track shorter than thirty seconds that is skipped does not count`() {
        state(1, 0, duration = 20_000L)
        (1..10).forEach {
            clock += 1_000
            state(1, it * 1_000L, duration = 20_000L)
        }
        assertTrue(state(2, 0).isEmpty())
    }
}
