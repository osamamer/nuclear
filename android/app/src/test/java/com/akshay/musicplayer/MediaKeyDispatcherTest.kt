package com.akshay.musicplayer

import android.view.KeyEvent
import com.akshay.musicplayer.media.service.MediaKeyAction
import com.akshay.musicplayer.media.service.MediaKeyDebouncer
import com.akshay.musicplayer.media.service.MediaKeyMapping
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MediaKeyDispatcherTest {
    @Test
    fun `car and headset keys map to the matching action`() {
        assertEquals(MediaKeyAction.PLAY, MediaKeyMapping.actionForKeyCode(KeyEvent.KEYCODE_MEDIA_PLAY))
        assertEquals(MediaKeyAction.PAUSE, MediaKeyMapping.actionForKeyCode(KeyEvent.KEYCODE_MEDIA_PAUSE))
        assertEquals(MediaKeyAction.PAUSE, MediaKeyMapping.actionForKeyCode(KeyEvent.KEYCODE_MEDIA_STOP))
        assertEquals(MediaKeyAction.TOGGLE, MediaKeyMapping.actionForKeyCode(KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE))
        assertEquals(MediaKeyAction.TOGGLE, MediaKeyMapping.actionForKeyCode(KeyEvent.KEYCODE_HEADSETHOOK))
        assertEquals(MediaKeyAction.NEXT, MediaKeyMapping.actionForKeyCode(KeyEvent.KEYCODE_MEDIA_NEXT))
        assertEquals(MediaKeyAction.PREVIOUS, MediaKeyMapping.actionForKeyCode(KeyEvent.KEYCODE_MEDIA_PREVIOUS))
        assertNull(MediaKeyMapping.actionForKeyCode(KeyEvent.KEYCODE_MEDIA_FAST_FORWARD))
    }

    @Test
    fun `legacy music service commands map to the matching action`() {
        assertEquals(MediaKeyAction.NEXT, MediaKeyMapping.actionForLegacyCommand("next"))
        assertEquals(MediaKeyAction.PREVIOUS, MediaKeyMapping.actionForLegacyCommand("previous"))
        assertEquals(MediaKeyAction.TOGGLE, MediaKeyMapping.actionForLegacyCommand("togglepause"))
        assertEquals(MediaKeyAction.PAUSE, MediaKeyMapping.actionForLegacyCommand("stop"))
        assertNull(MediaKeyMapping.actionForLegacyCommand("shuffle"))
    }

    @Test
    fun `two play-pause presses in quick succession toggle once instead of skipping`() {
        val debouncer = MediaKeyDebouncer()
        assertTrue(debouncer.accept(MediaKeyAction.TOGGLE, 1_000L))
        assertFalse(debouncer.accept(MediaKeyAction.TOGGLE, 1_200L))
        assertTrue(debouncer.accept(MediaKeyAction.TOGGLE, 1_000L + MediaKeyDebouncer.PLAYBACK_WINDOW_MS))
    }

    @Test
    fun `a duplicated next from two delivery paths skips only one song`() {
        val debouncer = MediaKeyDebouncer()
        assertTrue(debouncer.accept(MediaKeyAction.NEXT, 5_000L))
        assertFalse(debouncer.accept(MediaKeyAction.NEXT, 5_400L))
        assertTrue(debouncer.accept(MediaKeyAction.NEXT, 5_000L + MediaKeyDebouncer.SKIP_WINDOW_MS))
    }

    @Test
    fun `different keys pressed quickly are all applied`() {
        val debouncer = MediaKeyDebouncer()
        assertTrue(debouncer.accept(MediaKeyAction.PAUSE, 0L))
        assertTrue(debouncer.accept(MediaKeyAction.PLAY, 50L))
        assertTrue(debouncer.accept(MediaKeyAction.NEXT, 100L))
        assertTrue(debouncer.accept(MediaKeyAction.PREVIOUS, 150L))
    }
}
