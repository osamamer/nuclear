package com.akshay.musicplayer.data.backup

import com.squareup.moshi.JsonClass

@JsonClass(generateAdapter = true)
data class NuclearBackupData(
    val version: Int = 1,
    val timestamp: Long = System.currentTimeMillis(),
    val deviceInfo: String = "${android.os.Build.MANUFACTURER} ${android.os.Build.MODEL}",
    val onlinePlaylists: List<BackupOnlinePlaylist> = emptyList(),
    val localPlaylists: List<BackupLocalPlaylist> = emptyList(),
    val settings: BackupSettings? = null,
    val customLyrics: Map<String, String>? = emptyMap()
)

@JsonClass(generateAdapter = true)
data class BackupSettings(
    val heroPlaylistId: String = "curated_top_global",
    val heroPlaylistName: String? = null,
    val isDarkMode: Boolean = true,
    val showOnLockscreen: Boolean = true,
    val highRefreshRate: Boolean = false,
    val audioQuality: String = "Medium (160 kbps)",
    val thumbnailQuality: String = "Medium (480p)",
    val downloadQuality: String = "Lossless (FLAC)",
    val playButtonPosition: String = "Left",
    val enableLyrics: Boolean = true,
    val embedLyricsInDownload: Boolean = true,
    val enableSponsorBlock: Boolean = false,
    val skipSponsor: Boolean = true,
    val skipSelfPromo: Boolean = true,
    val skipInteraction: Boolean = true,
    val skipIntroOutro: Boolean = true,
    val skipNonMusicOffTopic: Boolean = true,
    val themeMode: String = "system",
    val usePureBlack: Boolean = false,
    val accentColorId: String = "sunset_orange",
    val fontScaleOption: String = "standard",
    val cornerRadiusOption: String = "rounded",
    val lyricsFontSizeOption: String = "standard"
)

@JsonClass(generateAdapter = true)
data class BackupOnlinePlaylist(
    val name: String,
    val description: String? = null,
    val artworkUrl: String? = null,
    val dateCreated: Long = System.currentTimeMillis(),
    val tracks: List<BackupTrack> = emptyList(),
    val spotifyUrl: String? = null
)

@JsonClass(generateAdapter = true)
data class BackupLocalPlaylist(
    val name: String,
    val dateCreated: Long = System.currentTimeMillis(),
    val tracks: List<BackupLocalTrackInfo> = emptyList()
)

@JsonClass(generateAdapter = true)
data class BackupLocalTrackInfo(
    val title: String,
    val artist: String,
    val orderIndex: Int = 0,
    val backgroundBias: Float? = null
)

@JsonClass(generateAdapter = true)
data class BackupTrack(
    val trackId: Long = 0L,
    val title: String,
    val artist: String,
    val artworkUrl: String? = null,
    val filePath: String,
    val duration: Long = 0L,
    val orderIndex: Int = 0,
    val backgroundBias: Float? = null
)
