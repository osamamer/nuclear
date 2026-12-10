@file:Suppress("DEPRECATION")
package com.akshay.musicplayer.ui.screens

import com.akshay.musicplayer.ui.components.SwipeToQueue
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.akshay.musicplayer.data.db.PlaylistEntity
import com.akshay.musicplayer.data.db.OnlinePlaylistEntity
import com.akshay.musicplayer.ui.components.DockedMiniPlayer
import com.akshay.musicplayer.ui.viewmodel.PlayerViewModel

private val BgDark: Color
    @Composable
    get() = if (com.akshay.musicplayer.ui.theme.LocalIsPureBlack.current) Color(0xFF000000) else MaterialTheme.colorScheme.background

private val AccentOrange: Color
    @Composable
    get() = com.akshay.musicplayer.ui.theme.LocalAccentColor.current

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun MainScreen(viewModel: PlayerViewModel) {
    val context = androidx.compose.ui.platform.LocalContext.current
    var selectedPlaylist by remember { mutableStateOf<PlaylistEntity?>(null) }
    var selectedNuclearPlaylist by remember { mutableStateOf<OnlinePlaylistEntity?>(null) }
    var selectedMix by remember { mutableStateOf<Pair<com.akshay.musicplayer.data.mixes.DailyMix, Int>?>(null) }
    var playlistToReturnTo by remember { mutableStateOf<PlaylistEntity?>(null) }
    var nuclearPlaylistToReturnTo by remember { mutableStateOf<OnlinePlaylistEntity?>(null) }
    var onlinePlaylistToReturnTo by remember { mutableStateOf<com.akshay.musicplayer.ui.screens.SelectedOnlinePlaylist?>(null) }
    var selectedTrackForPlaylist by remember { mutableStateOf<com.akshay.musicplayer.domain.models.TrackEntity?>(null) }
    val onlinePlaylists by viewModel.onlinePlaylists.collectAsState()
    var isSearchActive by remember { mutableStateOf(false) }
    val searchQuery by viewModel.searchQuery.collectAsState()

    val selectedArtistPage by viewModel.selectedArtistPage.collectAsState()
    val isLoadingArtistPage by viewModel.isLoadingArtistPage.collectAsState()
    val selectedOnlinePlaylist by viewModel.selectedOnlinePlaylist.collectAsState()

    var showSettingsScreen by remember { mutableStateOf(false) }
    var accountPages by remember { mutableStateOf(emptyList<AccountPage>()) }
    val hasUnbackedUpChanges by viewModel.hasUnbackedUpChanges.collectAsState()
    val googleAccount by viewModel.googleAccount.collectAsState()

    var browsePage by remember { mutableStateOf<BrowsePage?>(null) }
    var isClassicPlayerExpanded by remember { mutableStateOf(false) }

    val playbackState by viewModel.playbackState.collectAsState()
    val skipRefusalEvent by viewModel.skipRefusalEvents.collectAsState()
    val shakeOffset = remember { Animatable(0f) }
    val shakeDistancePx = with(androidx.compose.ui.platform.LocalDensity.current) { 12.dp.toPx() }
    LaunchedEffect(skipRefusalEvent) {
        if (skipRefusalEvent > 0L) {
            listOf(1f, -1f, 0.75f, -0.75f, 0.4f, -0.4f, 0f).forEach { amount ->
                shakeOffset.animateTo(amount * shakeDistancePx, animationSpec = tween(durationMillis = 45))
            }
        }
    }
    val activeAudioFormat by viewModel.activeAudioFormat.collectAsState()
    val currentTrack = remember(playbackState.currentTrackId, viewModel.getQueueTracks()) {
        viewModel.getQueueTracks().firstOrNull { it.id == playbackState.currentTrackId }
    }

    val clearPlayerReturn = {
        playlistToReturnTo = null
        nuclearPlaylistToReturnTo = null
        onlinePlaylistToReturnTo = null
    }

    val navigateToPlayer: () -> Unit = {
        clearPlayerReturn()
        isClassicPlayerExpanded = true
    }

    val navigateToPlayerFromLocalPlaylist: () -> Unit = {
        playlistToReturnTo = selectedPlaylist
        isClassicPlayerExpanded = true
    }

    val navigateToPlayerFromNuclearPlaylist: () -> Unit = {
        nuclearPlaylistToReturnTo = selectedNuclearPlaylist
        isClassicPlayerExpanded = true
    }

    val navigateToPlayerFromOnlinePlaylist: (com.akshay.musicplayer.ui.screens.SelectedOnlinePlaylist) -> Unit = { playlist ->
        onlinePlaylistToReturnTo = playlist
        isClassicPlayerExpanded = true
    }

    androidx.compose.runtime.LaunchedEffect(isClassicPlayerExpanded) {
        if (!isClassicPlayerExpanded) return@LaunchedEffect
        kotlinx.coroutines.delay(450)
        if (playlistToReturnTo != null) selectedPlaylist = null
        if (nuclearPlaylistToReturnTo != null) selectedNuclearPlaylist = null
        if (onlinePlaylistToReturnTo != null) viewModel.closeSelectedOnlinePlaylist()
    }

    androidx.activity.compose.BackHandler(enabled = browsePage != null) {
        browsePage = null
    }

    val returnFromPlayer: () -> Unit = {
        playlistToReturnTo?.let {
            selectedPlaylist = it
            playlistToReturnTo = null
        }
        nuclearPlaylistToReturnTo?.let {
            selectedNuclearPlaylist = it
            nuclearPlaylistToReturnTo = null
        }
        onlinePlaylistToReturnTo?.let {
            viewModel.setSelectedOnlinePlaylist(it)
            onlinePlaylistToReturnTo = null
        }
        isClassicPlayerExpanded = false
    }

    androidx.activity.compose.BackHandler(enabled = selectedArtistPage != null) {
        viewModel.closeArtist()
    }

    androidx.activity.compose.BackHandler(enabled = selectedOnlinePlaylist != null) {
        viewModel.closeSelectedOnlinePlaylist()
    }

    androidx.activity.compose.BackHandler(enabled = selectedPlaylist != null || selectedNuclearPlaylist != null) {
        selectedPlaylist = null
        selectedNuclearPlaylist = null
    }

    androidx.activity.compose.BackHandler(enabled = selectedMix != null) {
        selectedMix = null
    }

    androidx.activity.compose.BackHandler(enabled = showSettingsScreen) {
        showSettingsScreen = false
    }

    androidx.activity.compose.BackHandler(enabled = accountPages.isNotEmpty()) {
        accountPages = accountPages.dropLast(1)
    }

    val closeSearch: () -> Unit = {
        isSearchActive = false
        viewModel.resetSearch()
    }
    val isOverlayOpen = selectedPlaylist != null || selectedNuclearPlaylist != null || selectedMix != null ||
        selectedArtistPage != null || isLoadingArtistPage || selectedOnlinePlaylist != null ||
        isClassicPlayerExpanded || showSettingsScreen || accountPages.isNotEmpty()
    androidx.activity.compose.BackHandler(enabled = isSearchActive && !isOverlayOpen) {
        closeSearch()
    }

    androidx.activity.compose.BackHandler(enabled = browsePage == null && !isClassicPlayerExpanded && selectedPlaylist == null && selectedNuclearPlaylist == null && selectedMix == null && selectedArtistPage == null && selectedOnlinePlaylist == null && !isSearchActive && !showSettingsScreen && accountPages.isEmpty() && hasUnbackedUpChanges && googleAccount != null) {
        viewModel.performDriveBackup(context)
        (context as? android.app.Activity)?.moveTaskToBack(true)
    }

    val isDarkMode by viewModel.isDarkMode.collectAsState()

    val sharedPreferences = remember(context) { context.getSharedPreferences("nuclear_prefs", android.content.Context.MODE_PRIVATE) }
    var showOnboardingDialog by remember { mutableStateOf(!sharedPreferences.getBoolean("has_seen_google_onboarding", false)) }

    LaunchedEffect(showOnboardingDialog) {
        android.util.Log.d("NUCLEAR_ONBOARDING", "MainScreen state: showOnboardingDialog=$showOnboardingDialog, has_seen_google_onboarding=${sharedPreferences.getBoolean("has_seen_google_onboarding", false)}")
    }

    val googleSignInLauncher = androidx.activity.compose.rememberLauncherForActivityResult(
        contract = androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult()
    ) { result ->
        android.util.Log.d("NUCLEAR_AUTH", "googleSignInLauncher activity result: resultCode=${result.resultCode}")
        val task = com.google.android.gms.auth.api.signin.GoogleSignIn.getSignedInAccountFromIntent(result.data)
        try {
            val account = task.getResult(com.google.android.gms.common.api.ApiException::class.java)
            val email = account?.email
            android.util.Log.d("NUCLEAR_AUTH", "Google Sign-In success: $email")

            if (!email.isNullOrBlank()) {
                android.widget.Toast.makeText(context, "Verifying Google account $email...", android.widget.Toast.LENGTH_SHORT).show()
                viewModel.connectAndBackupGoogleAccount(context, email) { success, msg ->
                    android.util.Log.d("NUCLEAR_AUTH", "connectAndBackupGoogleAccount result: success=$success, msg=$msg")
                    if (success) {
                        viewModel.setGoogleAccount(account)
                        sharedPreferences.edit().putBoolean("has_seen_google_onboarding", true).apply()
                        android.widget.Toast.makeText(context, msg, android.widget.Toast.LENGTH_LONG).show()
                    } else {
                        android.widget.Toast.makeText(context, "Backup failed: $msg", android.widget.Toast.LENGTH_LONG).show()
                    }
                }
            }
        } catch (e: com.google.android.gms.common.api.ApiException) {
            android.util.Log.w("NUCLEAR_AUTH", "Google Sign-In failed: statusCode=${e.statusCode}", e)
            android.widget.Toast.makeText(context, "Sign-in cancelled", android.widget.Toast.LENGTH_SHORT).show()
        }
    }

    LaunchedEffect(Unit) {
        viewModel.initGoogleDriveAccount(context)
    }

    com.akshay.musicplayer.ui.components.VersionPickerHost(viewModel = viewModel, isDarkMode = isDarkMode)
    com.akshay.musicplayer.ui.components.SongInfoPickerHost(viewModel = viewModel, isDarkMode = isDarkMode)

    Scaffold(
        containerColor = if (isDarkMode) BgDark else Color.White,
        contentWindowInsets = WindowInsets(0, 0, 0, 0)
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .graphicsLayer { translationX = shakeOffset.value }
        ) {
            val googlePhotoUrl = googleAccount?.photoUrl?.toString()
            HomeScreen(
                viewModel = viewModel,
                onOpenLibrary = { browsePage = BrowsePage.Library },
                onOpenOffline = { browsePage = BrowsePage.Offline },
                onOpenSettings = { showSettingsScreen = true },
                onOpenAccountPage = { accountPages = listOf(it) },
                onSearchClick = { isSearchActive = true },
                onPlaylistClick = { selectedPlaylist = it },
                onOnlinePlaylistClick = { selectedNuclearPlaylist = it },
                onMixClick = { mix, number -> selectedMix = mix to number }
            )

            androidx.compose.animation.AnimatedVisibility(
                visible = browsePage == BrowsePage.Library,
                enter = androidx.compose.animation.slideInHorizontally(
                    initialOffsetX = { -it },
                    animationSpec = tween(280, easing = FastOutSlowInEasing)
                ) + androidx.compose.animation.fadeIn(tween(200)),
                exit = androidx.compose.animation.slideOutHorizontally(
                    targetOffsetX = { -it },
                    animationSpec = tween(240, easing = FastOutSlowInEasing)
                ) + androidx.compose.animation.fadeOut(tween(180)),
                modifier = Modifier.fillMaxSize()
            ) {
                LibraryScreen(
                    viewModel = viewModel,
                    googlePhotoUrl = googlePhotoUrl,
                    onBack = { browsePage = null },
                    onOpenSettings = { showSettingsScreen = true },
                    onPlaylistClick = { selectedPlaylist = it },
                    onOnlinePlaylistClick = { selectedNuclearPlaylist = it }
                )
            }

            if (browsePage == BrowsePage.Offline) {
                OfflineLibraryScreen(
                    viewModel = viewModel,
                    onPlaylistClick = { selectedPlaylist = it },
                    onOnlinePlaylistClick = { selectedNuclearPlaylist = it }
                )
            }
            if (browsePage == BrowsePage.Offline) {
                Surface(color = MaterialTheme.colorScheme.background) {
                    Row(
                        modifier = Modifier.fillMaxWidth().statusBarsPadding().height(60.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        IconButton(onClick = { browsePage = null }) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back to home")
                        }
                        Text(
                            "Offline library",
                            style = MaterialTheme.typography.titleMedium
                        )
                    }
                }
            }

            if (isSearchActive) {
                SearchScreen(
                    viewModel = viewModel,
                    isDarkMode = isDarkMode,
                    background = if (isDarkMode) BgDark else Color.White,
                    onClose = closeSearch,
                    onOpenArtist = { artist -> viewModel.openArtist(artist.id, artist.name, artist.thumbnailUrl) },
                    onOpenAlbumOrPlaylist = { item ->
                        viewModel.setSelectedOnlinePlaylist(
                            SelectedOnlinePlaylist(
                                id = item.id,
                                title = item.title,
                                subtitle = item.subtitle,
                                artworkUrl = item.artworkUrl
                            )
                        )
                    },
                    onOpenLocalPlaylist = { selectedPlaylist = it },
                    onOpenNuclearPlaylist = { selectedNuclearPlaylist = it },
                    onAddToPlaylist = { selectedTrackForPlaylist = it }
                )
            }

            // Overlay Playlist Detail
            if (selectedPlaylist != null) {
                PlaylistDetailScreen(
                    playlist = selectedPlaylist!!,
                    viewModel = viewModel,
                    onBack = { selectedPlaylist = null },
                    onNavigateToPlayer = navigateToPlayerFromLocalPlaylist
                )
            }

            if (selectedNuclearPlaylist != null) {
                val playlist = onlinePlaylists.firstOrNull { it.id == selectedNuclearPlaylist?.id } ?: selectedNuclearPlaylist!!
                val playlistTracksFlow = remember(playlist.id) { viewModel.getOnlinePlaylistTracks(playlist.id) }
                val playlistTracks by playlistTracksFlow.collectAsState(initial = emptyList())
                val playlistAddedDates by remember(playlist.id) { viewModel.getOnlinePlaylistTrackAddedDates(playlist.id) }
                    .collectAsState(initial = emptyMap())
                OnlinePlaylistDetailScreen(
                    title = playlist.name,
                    subtitle = "${playlistTracks.size} tracks",
                    description = playlist.description,
                    gradientColors = listOf(Color(0xFF8E2DE2), Color(0xFF4A00E0)),
                    tracks = playlistTracks,
                    isLoading = false,
                    isCustomUserPlaylist = true,
                    isDarkMode = isDarkMode,
                    viewModel = viewModel,
                    addSheetPinKey = "online:${playlist.id}",
                    spotifyUrl = playlist.spotifyUrl,
                    artworkUrl = playlist.artworkUrl,
                    onDownloadTrack = { track -> viewModel.downloadOnlineTrack(context, track) },
                    onRenamePlaylist = { viewModel.renameOnlinePlaylist(playlist.id, it) },
                    onDeletePlaylist = {
                        viewModel.deleteOnlinePlaylist(playlist.id)
                        selectedNuclearPlaylist = null
                    },
                    onBackClick = { selectedNuclearPlaylist = null },
                    onPlayAllClick = {
                        if (playlistTracks.isNotEmpty()) {
                            if (viewModel.playOnlinePlaylist(playlistTracks, 0)) {
                                navigateToPlayerFromNuclearPlaylist()
                            }
                        }
                    },
                    onShuffleClick = {
                        if (playlistTracks.isNotEmpty()) {
                            if (viewModel.playOnlineShuffle(playlistTracks)) {
                                navigateToPlayerFromNuclearPlaylist()
                            }
                        }
                    },
                    onTrackClick = { index ->
                        viewModel.playOnlinePlaylist(playlistTracks, index)
                    },
                    onRemoveTrack = { track -> viewModel.removeTrackFromOnlinePlaylist(playlist.id, track.id) },
                    onMoveTrack = { fromIndex, toIndex -> viewModel.moveTrackInOnlinePlaylist(playlist.id, fromIndex, toIndex) },
                    sortKey = "nuclear_${playlist.id}",
                    addedDates = playlistAddedDates,
                    onPlayTracks = { shown, index ->
                        viewModel.playOnlinePlaylist(shown, index)
                    }
                )
            }

            selectedMix?.let { (mix, number) ->
                val mixTracks = remember(mix) { mix.entities }
                OnlinePlaylistDetailScreen(
                    title = "Daily Mix $number",
                    subtitle = "${mixTracks.size - mix.newCount} of yours · ${mix.newCount} new for you",
                    description = "${mix.artists.joinToString(", ")} and more",
                    gradientColors = listOf(Color(0xFF8E2DE2), Color(0xFF4A00E0)),
                    tracks = mixTracks,
                    isLoading = false,
                    isDarkMode = isDarkMode,
                    viewModel = viewModel,
                    onDownloadTrack = { track -> viewModel.downloadOnlineTrack(context, track) },
                    onBackClick = { selectedMix = null },
                    onPlayAllClick = {
                        if (viewModel.playOnlinePlaylist(mixTracks, 0)) navigateToPlayer()
                    },
                    onShuffleClick = {
                        if (viewModel.playOnlineShuffle(mixTracks)) navigateToPlayer()
                    },
                    onTrackClick = { index -> viewModel.playOnlinePlaylist(mixTracks, index) },
                    onPlayTracks = { shown, index -> viewModel.playOnlinePlaylist(shown, index) }
                )
            }

            // Overlay Artist Detail Screen
            androidx.compose.animation.AnimatedVisibility(
                visible = selectedArtistPage != null,
                enter = androidx.compose.animation.slideInVertically(initialOffsetY = { it }) + androidx.compose.animation.fadeIn(tween(250)),
                exit = androidx.compose.animation.slideOutVertically(targetOffsetY = { it }) + androidx.compose.animation.fadeOut(tween(200)),
                modifier = Modifier.fillMaxSize()
            ) {
                ArtistDetailScreen(
                    artistPage = selectedArtistPage,
                    isLoading = isLoadingArtistPage,
                    isDarkMode = isDarkMode,
                    viewModel = viewModel,
                    onBackClick = { viewModel.closeArtist() },
                    onArtistClick = { artist ->
                        viewModel.openArtist(artist.id, artist.name, artist.thumbnailUrl)
                    },
                    onPlaylistClick = { pl ->
                        viewModel.setSelectedOnlinePlaylist(pl)
                    },
                    onNavigateToPlayer = navigateToPlayer
                )
            }

            // Overlay Selected Online Playlist / Album Details
            androidx.compose.animation.AnimatedVisibility(
                visible = selectedOnlinePlaylist != null,
                enter = androidx.compose.animation.slideInVertically(initialOffsetY = { it }) + androidx.compose.animation.fadeIn(tween(250)),
                exit = androidx.compose.animation.slideOutVertically(targetOffsetY = { it }) + androidx.compose.animation.fadeOut(tween(200)),
                modifier = Modifier.fillMaxSize()
            ) {
                if (selectedOnlinePlaylist != null) {
                    val pl = selectedOnlinePlaylist!!
                    var playlistTracks by remember(pl.id) { mutableStateOf<List<com.akshay.musicplayer.domain.models.TrackEntity>>(emptyList()) }
                    var isLoadingTracks by remember(pl.id) { mutableStateOf(true) }

                    LaunchedEffect(pl.id) {
                        isLoadingTracks = true
                        val query = if (pl.id == "LM") "browse:LM" else "browse:${pl.id}"
                        val fetched = viewModel.getCuratedPlaylistTracks(query)
                        playlistTracks = fetched
                        val trueDesc = viewModel.fetchPlaylistDescription(pl.id) ?: viewModel.getPlaylistDescription(pl.id)
                        if (!trueDesc.isNullOrBlank() && trueDesc != pl.description) {
                            viewModel.setSelectedOnlinePlaylist(pl.copy(description = trueDesc))
                        }
                        isLoadingTracks = false
                    }

                    val albumPlayCounts by androidx.compose.runtime.produceState(emptyMap<String, Long>(), pl.id, playlistTracks.isNotEmpty()) {
                        val artist = playlistTracks.firstOrNull()?.artist?.split(", ")?.firstOrNull()
                        value = if (pl.id.startsWith("MPREb") && !artist.isNullOrBlank()) {
                            com.akshay.musicplayer.data.remote.SpotifyPlayCounts.forAlbum(pl.title, artist)
                        } else emptyMap()
                    }

                    OnlinePlaylistDetailScreen(
                        playCounts = albumPlayCounts,
                        title = pl.title,
                        subtitle = pl.subtitle,
                        description = pl.description,
                        gradientColors = pl.gradientColors.map { Color(it) },
                        artworkUrl = pl.artworkUrl,
                        tracks = playlistTracks,
                        isLoading = isLoadingTracks,
                        isCustomUserPlaylist = pl.isYouTubeUserPlaylist,
                        isDarkMode = isDarkMode,
                        viewModel = viewModel,
                        onDownloadTrack = { track -> viewModel.downloadOnlineTrack(context, track) },
                        onBackClick = { viewModel.closeSelectedOnlinePlaylist() },
                        onPlayAllClick = {
                            if (playlistTracks.isNotEmpty()) {
                                if (viewModel.playOnlinePlaylist(playlistTracks, 0, pl)) {
                                    navigateToPlayerFromOnlinePlaylist(pl)
                                }
                            }
                        },
                        onShuffleClick = {
                            if (playlistTracks.isNotEmpty()) {
                                if (viewModel.playOnlinePlaylist(playlistTracks.shuffled(), 0, pl)) {
                                    navigateToPlayerFromOnlinePlaylist(pl)
                                }
                            }
                        },
                        onTrackClick = { idx ->
                            viewModel.playOnlinePlaylist(playlistTracks, idx, pl)
                        }
                    )
                }
            }

            val showBottomMiniPlayer = currentTrack != null && !isClassicPlayerExpanded
            run {
                androidx.compose.animation.AnimatedVisibility(
                    visible = showBottomMiniPlayer,
                    enter = androidx.compose.animation.fadeIn(animationSpec = tween(180, delayMillis = 60)) +
                            androidx.compose.animation.scaleIn(initialScale = 0.88f, transformOrigin = TransformOrigin(0.5f, 0.5f)),
                    exit = androidx.compose.animation.fadeOut(animationSpec = tween(150)) +
                            androidx.compose.animation.scaleOut(targetScale = 0.88f, transformOrigin = TransformOrigin(0.5f, 0.5f)),
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .navigationBarsPadding()
                        .padding(bottom = 10.dp)
                ) {
                    DockedMiniPlayer(
                        track = currentTrack,
                        playbackState = playbackState,
                        audioFormat = activeAudioFormat,
                        isDarkMode = isDarkMode,
                        onExpandClick = {
                            val onlinePl = selectedOnlinePlaylist
                            when {
                                selectedPlaylist != null -> navigateToPlayerFromLocalPlaylist()
                                selectedNuclearPlaylist != null -> navigateToPlayerFromNuclearPlaylist()
                                onlinePl != null -> navigateToPlayerFromOnlinePlaylist(onlinePl)
                                else -> navigateToPlayer()
                            }
                        },
                        onPlayPauseClick = { viewModel.togglePlayPause() },
                        onPreviousClick = { viewModel.playPreviousTrack() },
                        onNextClick = { viewModel.playNextTrack() }
                    )
                }
            }

            // Full-screen Classic Player Expansion (Animates directly into/from floating mini player)
            androidx.compose.animation.AnimatedVisibility(
                visible = isClassicPlayerExpanded && currentTrack != null,
                modifier = Modifier.fillMaxSize(),
                enter = androidx.compose.animation.slideInVertically(
                    initialOffsetY = { (it * 0.80f).toInt() },
                    animationSpec = androidx.compose.animation.core.spring(
                        dampingRatio = 0.85f,
                        stiffness = 400f
                    )
                ) + androidx.compose.animation.scaleIn(
                    initialScale = 0.40f,
                    transformOrigin = TransformOrigin(0.5f, 0.90f),
                    animationSpec = androidx.compose.animation.core.spring(
                        dampingRatio = 0.85f,
                        stiffness = 400f
                    )
                ) + androidx.compose.animation.fadeIn(androidx.compose.animation.core.tween(200)),
                exit = androidx.compose.animation.slideOutVertically(
                    targetOffsetY = { (it * 0.80f).toInt() },
                    animationSpec = androidx.compose.animation.core.tween(260, easing = FastOutSlowInEasing)
                ) + androidx.compose.animation.scaleOut(
                    targetScale = 0.40f,
                    transformOrigin = TransformOrigin(0.5f, 0.90f),
                    animationSpec = androidx.compose.animation.core.tween(260, easing = FastOutSlowInEasing)
                ) + androidx.compose.animation.fadeOut(androidx.compose.animation.core.tween(220))
            ) {
                if (currentTrack != null) {
                    ClassicPlayerScreen(
                        track = currentTrack,
                        viewModel = viewModel,
                        onCollapseClick = returnFromPlayer,
                        onNavigateAway = {
                            clearPlayerReturn()
                            isClassicPlayerExpanded = false
                        }
                    )
                }
            }


            // Add to Playlist Bottom Sheet (YouTube, Online, Local)
            if (selectedTrackForPlaylist != null) {
                com.akshay.musicplayer.ui.components.AddToPlaylistBottomSheet(
                    track = selectedTrackForPlaylist!!,
                    viewModel = viewModel,
                    isDarkMode = isDarkMode,
                    onDismiss = { selectedTrackForPlaylist = null }
                )
            }

        }



        // Dedicated Full-Page Settings Screen Overlay with smooth slide-up animation
        androidx.compose.animation.AnimatedVisibility(
            visible = showSettingsScreen,
            enter = androidx.compose.animation.slideInVertically(
                initialOffsetY = { it },
                animationSpec = spring(stiffness = androidx.compose.animation.core.Spring.StiffnessMediumLow)
            ) + androidx.compose.animation.fadeIn(tween(250)),
            exit = androidx.compose.animation.slideOutVertically(
                targetOffsetY = { it },
                animationSpec = spring(stiffness = androidx.compose.animation.core.Spring.StiffnessMediumLow)
            ) + androidx.compose.animation.fadeOut(tween(200)),
            modifier = Modifier.fillMaxSize()
        ) {
            SettingsScreen(
                viewModel = viewModel,
                onBackClick = { showSettingsScreen = false },
                onOpenAccount = { accountPages = listOf(AccountPage.ACCOUNT) }
            )
        }

        // Nuclear account pages: account, taste, history and favorites
        androidx.compose.animation.AnimatedVisibility(
            visible = accountPages.isNotEmpty(),
            enter = androidx.compose.animation.fadeIn(tween(200)),
            exit = androidx.compose.animation.fadeOut(tween(160)),
            modifier = Modifier.fillMaxSize()
        ) {
            var lastPage by remember { mutableStateOf(AccountPage.ACCOUNT) }
            accountPages.lastOrNull()?.let { lastPage = it }
            AccountScreens(
                page = lastPage,
                viewModel = viewModel,
                onOpenPage = { accountPages = accountPages + it },
                onOpenArtist = {
                    accountPages = emptyList()
                    showSettingsScreen = false
                    viewModel.openArtistByName(it)
                },
                onBack = { accountPages = accountPages.dropLast(1) }
            )
        }


        // Floating skip-countdown bubble (red while counting down, green once skipping is allowed)
        // plus a second bubble for the fast-forward wait. Both hide 3s after turning green.
        val skipCountdown by viewModel.skipCountdown.collectAsState()
        val forwardCountdown by viewModel.forwardCountdown.collectAsState()
        com.akshay.musicplayer.ui.components.SkipCountdownOverlay(
            skipCountdown = skipCountdown,
            forwardCountdown = forwardCountdown
        )

        // First-Launch Google Drive Backup Onboarding Dialog
        if (showOnboardingDialog) {
            com.akshay.musicplayer.ui.components.GoogleBackupOnboardingDialog(
                isDarkMode = isDarkMode,
                onSignInClick = {
                    showOnboardingDialog = false
                    val repo = com.akshay.musicplayer.data.backup.GoogleDriveBackupRepository(context)
                    googleSignInLauncher.launch(repo.getSignInIntent(context))
                },
                onSkipClick = {
                    showOnboardingDialog = false
                    sharedPreferences.edit().putBoolean("has_seen_google_onboarding", true).apply()
                }
            )
        }
    }
}

private enum class BrowsePage { Library, Offline }
