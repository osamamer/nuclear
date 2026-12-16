package com.akshay.musicplayer.media.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.util.Log

class CarMediaCommandReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val command = when (intent.action) {
            ACTION_COMMAND -> intent.getStringExtra("command")
            else -> intent.action?.substringAfterLast('.')
        } ?: return
        val player = MusicPlayerService.activeSession?.player
        if (player == null) {
            Log.i(TAG, "Car media command $command ignored: no active session")
            return
        }
        MediaKeyDispatcher.handleLegacyCommand(command, player, "broadcast ${intent.action}")
    }

    companion object {
        private const val TAG = "CarMediaCommand"
        const val ACTION_COMMAND = "com.android.music.musicservicecommand"

        val ACTIONS = listOf(
            ACTION_COMMAND,
            "$ACTION_COMMAND.next",
            "$ACTION_COMMAND.previous",
            "$ACTION_COMMAND.togglepause",
            "$ACTION_COMMAND.pause",
            "$ACTION_COMMAND.play",
            "$ACTION_COMMAND.stop"
        )

        fun intentFilter(): IntentFilter = IntentFilter().apply {
            ACTIONS.forEach { action -> addAction(action) }
        }
    }
}
