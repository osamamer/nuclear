package com.akshay.musicplayer

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.akshay.musicplayer.data.LegacyDataMigration
import com.akshay.musicplayer.ui.viewmodel.managers.YouTubeAuthManager.KeystoreCrypto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.security.KeyStore

@RunWith(AndroidJUnit4::class)
class LegacyDataMigrationTest {
    private val context: Context = InstrumentationRegistry.getInstrumentation().targetContext
    private val prefsDir = File(context.applicationInfo.dataDir, "shared_prefs")

    @Before
    fun removeCurrentData() {
        listOf("nuclear_prefs", "nuclear_equalizer_prefs", "nuclear_yt_auth", "mueso_prefs", "mueso_equalizer_prefs", "mueso_yt_auth")
            .forEach { context.deleteSharedPreferences(it) }
        listOf("nuclear_database", "mueso_database").forEach { context.deleteDatabase(it) }
    }

    @Test
    fun oldDataIsAvailableUnderTheNewNames() {
        context.getSharedPreferences("mueso_prefs", Context.MODE_PRIVATE).edit()
            .putString("playlist_track_sort_mueso_5", "TITLE").putString("theme_mode", "dark").commit()
        context.getSharedPreferences("mueso_equalizer_prefs", Context.MODE_PRIVATE).edit().putInt("eq_preset", 3).commit()
        val cookie = KeystoreCrypto.encrypt("SID=secret/value", "mueso_ytm_auth_key")
        context.getSharedPreferences("mueso_yt_auth", Context.MODE_PRIVATE).edit()
            .putString("ytm_auth_cookie", cookie)
            .putString("ytm_saved_accounts_json", org.json.JSONArray().put(org.json.JSONObject().put("cookieString", cookie)).toString())
            .commit()
        SQLiteDatabase.openOrCreateDatabase(context.getDatabasePath("mueso_database").apply { parentFile?.mkdirs() }, null).use {
            it.execSQL("CREATE TABLE marker (id INTEGER)")
            it.execSQL("INSERT INTO marker VALUES (42)")
        }

        LegacyDataMigration.run(context)

        val prefs = context.getSharedPreferences("nuclear_prefs", Context.MODE_PRIVATE)
        assertEquals("TITLE", prefs.getString("playlist_track_sort_nuclear_5", null))
        assertEquals("dark", prefs.getString("theme_mode", null))
        assertEquals("Music/Mueso", prefs.getString("download_folder", null))
        assertEquals(3, context.getSharedPreferences("nuclear_equalizer_prefs", Context.MODE_PRIVATE).getInt("eq_preset", 0))
        val auth = context.getSharedPreferences("nuclear_yt_auth", Context.MODE_PRIVATE)
        assertEquals("SID=secret/value", KeystoreCrypto.decrypt(auth.getString("ytm_auth_cookie", "")!!))
        val saved = org.json.JSONArray(auth.getString("ytm_saved_accounts_json", "")).getJSONObject(0).getString("cookieString")
        assertEquals("SID=secret/value", KeystoreCrypto.decrypt(saved))
        SQLiteDatabase.openDatabase(context.getDatabasePath("nuclear_database").path, null, SQLiteDatabase.OPEN_READONLY).use { database ->
            database.rawQuery("SELECT id FROM marker", null).use {
                assertTrue(it.moveToFirst())
                assertEquals(42, it.getInt(0))
            }
        }
        assertFalse(File(prefsDir, "mueso_prefs.xml").exists())
        assertFalse(context.getDatabasePath("mueso_database").exists())
        assertFalse(KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.containsAlias("mueso_ytm_auth_key"))
    }

    @Test
    fun freshInstallKeepsTheNewDefaults() {
        LegacyDataMigration.run(context)
        assertFalse(context.getSharedPreferences("nuclear_prefs", Context.MODE_PRIVATE).contains("download_folder"))
    }
}
