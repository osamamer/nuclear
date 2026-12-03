package com.akshay.musicplayer.data.remote

import android.content.Context
import com.akshay.musicplayer.data.remote.innertube.InnerTubeShelf
import com.squareup.moshi.Moshi
import com.squareup.moshi.Types
import com.squareup.moshi.kotlin.reflect.KotlinJsonAdapterFactory
import java.io.File

data class CachedExplore(
    val explore: List<InnerTubeShelf>,
    val charts: List<InnerTubeShelf>,
    val savedAt: Long
) {
    fun isFresh(now: Long = System.currentTimeMillis()): Boolean =
        now - savedAt < ExploreCache.FRESH_FOR_MS
}

class ExploreCache(private val directory: File) {
    constructor(context: Context) : this(File(context.filesDir, "explore-cache"))

    private val adapter by lazy {
        Moshi.Builder()
        .addLast(KotlinJsonAdapterFactory())
        .build()
        .adapter(CachedExplore::class.java)
    }

    private fun fileFor(key: String): File =
        File(directory, key.lowercase().replace(Regex("[^a-z0-9]+"), "-") + ".json")

    fun read(key: String): CachedExplore? = runCatching {
        val file = fileFor(key)
        if (file.exists()) adapter.fromJson(file.readText()) else null
    }.getOrNull()

    fun write(key: String, explore: List<InnerTubeShelf>, charts: List<InnerTubeShelf>) {
        if (explore.isEmpty() && charts.isEmpty()) return
        runCatching {
            directory.mkdirs()
            val target = fileFor(key)
            val temp = File(directory, target.name + ".tmp")
            temp.writeText(adapter.toJson(CachedExplore(explore, charts, System.currentTimeMillis())))
            temp.renameTo(target)
        }
    }

    companion object {
        const val FRESH_FOR_MS = 30 * 60 * 1000L

        fun keyFor(mood: String, isSignedIn: Boolean): String =
            "$mood-${if (isSignedIn) "signed-in" else "guest"}"
    }
}
