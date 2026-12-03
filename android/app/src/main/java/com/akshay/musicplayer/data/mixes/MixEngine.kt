package com.akshay.musicplayer.data.mixes

import com.akshay.musicplayer.data.TrackVersionStore
import com.akshay.musicplayer.data.account.SyncText
import com.akshay.musicplayer.domain.models.TrackEntity
import kotlin.random.Random

/** The parts of daily mixes and smart shuffle that don't touch the network. */
object MixEngine {
    const val SMART_SHUFFLE_EVERY = 3
    const val OWN_BETWEEN_NEW = 2

    fun primaryArtistKey(track: TrackEntity): String =
        SyncText.normalizeName(track.artist.split(Regex("(?i),|&|\\bfeat\\.?\\b|\\bfeaturing\\b")).first())

    /** [own] with one of [recommended] after every [ownBetween] songs; leftovers go at the end. */
    fun weave(own: List<TrackEntity>, recommended: List<TrackEntity>, ownBetween: Int): List<TrackEntity> {
        val pending = ArrayDeque(recommended)
        val woven = mutableListOf<TrackEntity>()
        own.forEachIndexed { index, track ->
            woven += track
            if ((index + 1) % ownBetween == 0) pending.removeFirstOrNull()?.let { woven += it }
        }
        return woven + pending
    }

    /** Where smart shuffle's [count] songs go in a queue of [ownCount] songs that starts at index 0. */
    fun smartShufflePositions(ownCount: Int, count: Int, every: Int = SMART_SHUFFLE_EVERY): List<Int> =
        (0 until minOf(count, ownCount / every)).map { slot -> (slot + 1) * every + slot }

    fun uniqueSongs(tracks: List<TrackEntity>): List<TrackEntity> {
        val seen = mutableSetOf<String>()
        return tracks.filter { seen.add(TrackVersionStore.keyOf(it)) }
    }

    fun freshOnly(candidates: List<TrackEntity>, known: Set<String>, blockedArtists: Set<String> = emptySet()) =
        uniqueSongs(candidates).filter {
            TrackVersionStore.keyOf(it) !in known && primaryArtistKey(it) !in blockedArtists
        }

    fun groupByArtist(library: List<TrackEntity>): Map<String, List<TrackEntity>> =
        uniqueSongs(library).groupBy(::primaryArtistKey).filterKeys { it.isNotBlank() && it !in UNKNOWN_ARTISTS }

    private val UNKNOWN_ARTISTS = setOf("unknown", "unknown artist", "<unknown>", "various artists")

    /** Up to [count] artists to build mixes around, favouring the ones you have most songs by. */
    fun pickAnchors(byArtist: Map<String, List<TrackEntity>>, count: Int, random: Random): List<String> {
        val pool = byArtist.entries.sortedByDescending { it.value.size }.take(16).toMutableList()
        val chosen = mutableListOf<String>()
        while (chosen.size < count && pool.isNotEmpty()) {
            val total = pool.sumOf { kotlin.math.sqrt(it.value.size.toDouble()) }
            var threshold = random.nextDouble() * total
            val index = pool.indexOfFirst {
                threshold -= kotlin.math.sqrt(it.value.size.toDouble())
                threshold <= 0
            }.takeIf { it >= 0 } ?: pool.lastIndex
            chosen += pool.removeAt(index).key
        }
        return chosen
    }
}
