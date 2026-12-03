package com.akshay.musicplayer.data

import android.content.Context
import android.util.Log
import com.akshay.musicplayer.ui.viewmodel.managers.YouTubeAuthManager
import java.io.File
import java.security.KeyStore

/**
 * Carries data stored under the app's former name over to the current names.
 * Runs before anything opens the preferences or database, and does nothing once the old files are gone.
 */
object LegacyDataMigration {
    const val BACKUP_FILE = "mueso_backup.json"
    const val DOWNLOAD_FOLDER = "Music/Mueso"

    private const val TAG = "NUCLEAR_MIGRATION"
    private const val OLD = "mueso"
    private const val NEW = "nuclear"
    private const val SORT_KEY_PREFIX = "playlist_track_sort_"
    private const val AUTH_PREFS = "nuclear_yt_auth"
    private const val OLD_AUTH_KEY_ALIAS = "mueso_ytm_auth_key"
    private val ENCRYPTED_VALUE = Regex("""enc:[A-Za-z0-9+/=\\]+""")

    fun run(context: Context) {
        try {
            val prefsDir = File(context.applicationInfo.dataDir, "shared_prefs")
            val database = context.getDatabasePath("${OLD}_database")
            val mainPrefs = File(prefsDir, "${OLD}_prefs.xml")
            if ((database.exists() || mainPrefs.exists()) && !File(prefsDir, "${NEW}_prefs.xml").exists()) {
                updateMainPrefs(context)
            }
            moveDatabase(database)
            listOf("equalizer_prefs", "yt_auth", "prefs").forEach { movePrefs(prefsDir, it) }
            reencryptYouTubeLogin(context)
        } catch (e: Exception) {
            Log.e(TAG, "Could not carry over data stored under the old name", e)
        }
    }

    fun renameKey(key: String): String =
        if (key.startsWith("$SORT_KEY_PREFIX${OLD}_")) key.replaceFirst("${OLD}_", "${NEW}_") else key

    private fun moveDatabase(database: File) {
        val target = File(database.parentFile, "${NEW}_database")
        if (!database.exists() || target.exists()) return
        listOf("-wal", "-shm", "-journal", "").forEach { suffix -> move(File(database.path + suffix), File(target.path + suffix)) }
    }

    private fun movePrefs(directory: File, name: String) =
        move(File(directory, "${OLD}_$name.xml"), File(directory, "${NEW}_$name.xml"))

    private fun move(source: File, target: File) {
        if (!source.exists() || target.exists()) return
        check(source.renameTo(target)) { "Could not rename ${source.name}" }
    }

    private fun updateMainPrefs(context: Context) {
        val prefs = context.getSharedPreferences("${OLD}_prefs", Context.MODE_PRIVATE)
        val editor = prefs.edit()
        prefs.all.forEach { (key, value) ->
            val renamed = renameKey(key)
            if (renamed != key && value is String) editor.remove(key).putString(renamed, value)
        }
        if (!prefs.contains("download_folder")) editor.putString("download_folder", DOWNLOAD_FOLDER)
        check(editor.commit()) { "Could not save renamed settings" }
    }

    private fun reencryptYouTubeLogin(context: Context) {
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        if (!keyStore.containsAlias(OLD_AUTH_KEY_ALIAS)) return
        val prefs = context.getSharedPreferences(AUTH_PREFS, Context.MODE_PRIVATE)
        val editor = prefs.edit()
        var isComplete = true
        prefs.all.forEach { (key, value) ->
            if (value !is String) return@forEach
            editor.putString(key, ENCRYPTED_VALUE.replace(value) { match ->
                val encrypted = match.value.replace("\\", "")
                val plaintext = YouTubeAuthManager.KeystoreCrypto.decrypt(encrypted, OLD_AUTH_KEY_ALIAS)
                val reencrypted = if (plaintext == encrypted) plaintext else YouTubeAuthManager.KeystoreCrypto.encrypt(plaintext)
                if (plaintext == encrypted || reencrypted == plaintext) {
                    isComplete = false
                    match.value
                } else {
                    reencrypted
                }
            })
        }
        if (editor.commit() && isComplete) keyStore.deleteEntry(OLD_AUTH_KEY_ALIAS)
    }
}
