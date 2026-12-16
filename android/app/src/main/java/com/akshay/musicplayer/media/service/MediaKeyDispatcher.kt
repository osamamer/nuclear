package com.akshay.musicplayer.media.service

import android.os.SystemClock
import android.util.Log
import android.view.KeyEvent
import androidx.media3.common.Player

enum class MediaKeyAction {
    PLAY,
    PAUSE,
    TOGGLE,
    NEXT,
    PREVIOUS
}

object MediaKeyMapping {
    fun actionForKeyCode(keyCode: Int): MediaKeyAction? = when (keyCode) {
        KeyEvent.KEYCODE_MEDIA_PLAY -> MediaKeyAction.PLAY
        KeyEvent.KEYCODE_MEDIA_PAUSE -> MediaKeyAction.PAUSE
        KeyEvent.KEYCODE_MEDIA_STOP -> MediaKeyAction.PAUSE
        KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> MediaKeyAction.TOGGLE
        KeyEvent.KEYCODE_HEADSETHOOK -> MediaKeyAction.TOGGLE
        KeyEvent.KEYCODE_MEDIA_NEXT -> MediaKeyAction.NEXT
        KeyEvent.KEYCODE_MEDIA_PREVIOUS -> MediaKeyAction.PREVIOUS
        else -> null
    }

    fun actionForLegacyCommand(command: String): MediaKeyAction? = when (command) {
        "next" -> MediaKeyAction.NEXT
        "previous" -> MediaKeyAction.PREVIOUS
        "togglepause" -> MediaKeyAction.TOGGLE
        "pause" -> MediaKeyAction.PAUSE
        "stop" -> MediaKeyAction.PAUSE
        "play" -> MediaKeyAction.PLAY
        else -> null
    }
}

class MediaKeyDebouncer(
    private val skipWindowMs: Long = SKIP_WINDOW_MS,
    private val playbackWindowMs: Long = PLAYBACK_WINDOW_MS
) {
    private var lastAction: MediaKeyAction? = null
    private var lastAcceptedAtMs: Long = Long.MIN_VALUE

    @Synchronized
    fun accept(action: MediaKeyAction, nowMs: Long): Boolean {
        val window = if (action == MediaKeyAction.NEXT || action == MediaKeyAction.PREVIOUS) skipWindowMs else playbackWindowMs
        val isDuplicate = action == lastAction &&
            lastAcceptedAtMs != Long.MIN_VALUE &&
            nowMs - lastAcceptedAtMs in 0 until window
        if (isDuplicate) return false
        lastAction = action
        lastAcceptedAtMs = nowMs
        return true
    }

    companion object {
        const val SKIP_WINDOW_MS = 700L
        const val PLAYBACK_WINDOW_MS = 350L
    }
}

object MediaKeyDispatcher {
    private const val TAG = "NuclearMediaKeys"
    private val debouncer = MediaKeyDebouncer()

    fun handleKeyEvent(keyEvent: KeyEvent, player: Player, source: String): Boolean {
        val action = MediaKeyMapping.actionForKeyCode(keyEvent.keyCode)
        Log.i(
            TAG,
            "Key from $source: ${KeyEvent.keyCodeToString(keyEvent.keyCode)} action=${keyEvent.action} repeat=${keyEvent.repeatCount} -> $action"
        )
        if (action == null) return false
        if (keyEvent.action != KeyEvent.ACTION_DOWN) return true
        if (keyEvent.repeatCount > 0) {
            Log.i(TAG, "Ignoring auto-repeat of ${KeyEvent.keyCodeToString(keyEvent.keyCode)}")
            return true
        }
        dispatch(action, player, source)
        return true
    }

    fun handleLegacyCommand(command: String, player: Player, source: String): Boolean {
        val action = MediaKeyMapping.actionForLegacyCommand(command)
        Log.i(TAG, "Legacy command from $source: $command -> $action")
        if (action == null) return false
        dispatch(action, player, source)
        return true
    }

    private fun dispatch(action: MediaKeyAction, player: Player, source: String) {
        if (!debouncer.accept(action, SystemClock.uptimeMillis())) {
            Log.i(TAG, "Dropping duplicate $action from $source")
            return
        }
        Log.i(TAG, "Applying $action from $source (playWhenReady=${player.playWhenReady}, state=${player.playbackState})")
        when (action) {
            MediaKeyAction.PLAY -> resume(player)
            MediaKeyAction.PAUSE -> player.pause()
            MediaKeyAction.TOGGLE -> if (isActivelyPlaying(player)) player.pause() else resume(player)
            MediaKeyAction.NEXT -> player.seekToNext()
            MediaKeyAction.PREVIOUS -> player.seekToPrevious()
        }
    }

    private fun isActivelyPlaying(player: Player): Boolean =
        player.playWhenReady &&
            player.playbackState != Player.STATE_IDLE &&
            player.playbackState != Player.STATE_ENDED

    private fun resume(player: Player) {
        val isStale = player.playbackState == Player.STATE_IDLE || player.playbackState == Player.STATE_ENDED
        val resumeHandler = MediaSessionBridge.onResumeRequested
        if (isStale && resumeHandler != null) {
            resumeHandler.invoke()
            return
        }
        player.play()
    }
}
