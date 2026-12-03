package com.akshay.musicplayer

import android.app.Application
import android.content.Context

@android.annotation.SuppressLint("StaticFieldLeak")
object AppContainer {
    private lateinit var context: Context

    fun initialize(context: Context) {
        this.context = context.applicationContext
    }

    fun getContext(): Context = context
}

class MusicPlayerApplication : Application() {
    override fun attachBaseContext(base: Context) {
        super.attachBaseContext(base)
        com.akshay.musicplayer.data.LegacyDataMigration.run(this)
    }

    override fun onCreate() {
        super.onCreate()
        resetRetiredSettings()
        val defaultHandler = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, throwable ->
            var cause: Throwable? = throwable
            var isForegroundException = false
            while (cause != null) {
                val name = cause.javaClass.simpleName
                if (name == "ForegroundServiceStartNotAllowedException" ||
                    (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S && cause is android.app.ForegroundServiceStartNotAllowedException)) {
                    isForegroundException = true
                    break
                }
                cause = cause.cause
            }
            if (isForegroundException) {
                android.util.Log.w("MusicPlayerApp", "Caught and suppressed unhandled ForegroundServiceStartNotAllowedException to prevent crash: ${throwable.message}")
            } else {
                CrashReport.save(this, throwable)
                defaultHandler?.uncaughtException(thread, throwable)
            }
        }

        AppContainer.initialize(this)
        com.akshay.musicplayer.media.service.SkipFrictionPrefs.load(this)
        com.akshay.musicplayer.data.remote.NetworkMonitor.initialize(this)
        try {
            com.akshay.musicplayer.data.remote.stream.OnlineStreamExtractor.init(this)
        } catch (e: Exception) {
            android.util.Log.e("MusicPlayerApp", "Failed to pre-initialize OnlineStreamExtractor", e)
        }
    }

    private fun resetRetiredSettings() {
        getSharedPreferences("nuclear_prefs", MODE_PRIVATE).edit()
            .putBoolean("use_pure_black", false)
            .putString("font_scale_option", "standard")
            .putBoolean("high_refresh_rate", true)
            .putBoolean("enable_sponsorblock", false)
            .putBoolean("studio_master_clarity", false)
            .putBoolean("bit_perfect_mode", false)
            .putBoolean("lossless_streaming_enabled", false)
            .putBoolean("show_on_lockscreen", false)
            .apply()
    }
}
