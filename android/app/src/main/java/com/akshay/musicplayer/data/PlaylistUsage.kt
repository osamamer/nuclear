package com.akshay.musicplayer.data

import kotlin.math.pow

/**
 * How much you listen to each playlist, for ordering them. Every song you play from a playlist
 * adds [SONG_CREDIT] (starting one adds [START_CREDIT]), and old listening fades with a
 * [HALF_LIFE_MS] half-life, so a playlist climbs steadily while you use it and sinks when you stop.
 */
data class PlaylistUsage(val score: Double, val updatedAt: Long) {
    fun decayed(now: Long): Double =
        score * 0.5.pow((now - updatedAt).coerceAtLeast(0L).toDouble() / HALF_LIFE_MS)

    fun credited(credit: Double, now: Long) = PlaylistUsage(decayed(now) + credit, now)

    companion object {
        const val HALF_LIFE_MS = 7L * 24 * 60 * 60 * 1000
        const val START_CREDIT = 2.0
        const val SONG_CREDIT = 1.0

        fun scoreOf(usage: Map<String, PlaylistUsage>, key: String, now: Long): Double =
            usage[key]?.decayed(now) ?: 0.0
    }
}
