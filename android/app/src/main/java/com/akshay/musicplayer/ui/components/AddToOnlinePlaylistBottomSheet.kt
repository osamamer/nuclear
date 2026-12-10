package com.akshay.musicplayer.ui.components

import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.PlaylistAdd
import androidx.compose.material.icons.automirrored.filled.PlaylistPlay
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.PushPin
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewModelScope
import coil.compose.AsyncImage
import com.akshay.musicplayer.data.db.OnlinePlaylistEntity
import com.akshay.musicplayer.data.db.PlaylistEntity
import com.akshay.musicplayer.data.remote.innertube.InnerTubePlaylist
import com.akshay.musicplayer.domain.models.TrackEntity
import com.akshay.musicplayer.ui.screens.CreateOnlinePlaylistDialog
import com.akshay.musicplayer.ui.screens.CreatePlaylistDialog
import com.akshay.musicplayer.ui.viewmodel.PlayerViewModel
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch

private val AccentOrange: Color
    @Composable
    get() = com.akshay.musicplayer.ui.theme.LocalAccentColor.current


sealed class PlaylistItemWrapper {
    abstract val key: String
    abstract val name: String

    data class YouTube(val playlist: InnerTubePlaylist) : PlaylistItemWrapper() {
        override val key get() = "youtube:${playlist.id}"
        override val name get() = playlist.title
    }
    data class CustomOnline(val playlist: OnlinePlaylistEntity) : PlaylistItemWrapper() {
        override val key get() = "online:${playlist.id}"
        override val name get() = playlist.name
    }
    data class Local(val playlist: PlaylistEntity) : PlaylistItemWrapper() {
        override val key get() = "local:${playlist.id}"
        override val name get() = playlist.name
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AddToPlaylistBottomSheet(
    track: TrackEntity? = null,
    tracks: List<TrackEntity> = emptyList(),
    viewModel: PlayerViewModel,
    isDarkMode: Boolean = true,
    likedHint: Boolean? = null,
    onDismiss: () -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val context = LocalContext.current
    val effectiveTracks = remember(track, tracks) {
        if (track != null) listOf(track) else tracks
    }

    val isYouTubeLoggedIn by viewModel.isYouTubeLoggedIn.collectAsState()
    val youtubeUserPlaylists by viewModel.youtubeUserPlaylists.collectAsState()
    val onlinePlaylists by viewModel.onlinePlaylists.collectAsState()
    val offlinePlaylists by viewModel.playlists.collectAsState()

    var showCreateDialog by remember { mutableStateOf(false) }
    var searchText by remember { mutableStateOf("") }
    // What the user ticked or unticked; nothing is saved until Done.
    val changes = remember { mutableStateMapOf<String, Boolean>() }
    // Whether the song is in each playlist right now. YouTube playlists are filled in as they are shown.
    val saved = remember { mutableStateMapOf<String, Boolean>() }
    // Playlists listed first: the ones that already had the song, and the ones just created.
    var pinnedKeys by remember { mutableStateOf<Set<String>?>(null) }
    val account = remember { com.akshay.musicplayer.data.account.AccountRepository.get(context) }
    val singleTrack = effectiveTracks.singleOrNull()
    // Liked state when the sheet opened, and what the user set it to.
    var wasLiked by remember { mutableStateOf(likedHint) }
    var isLiked by remember { mutableStateOf(likedHint) }
    LaunchedEffect(singleTrack) {
        if (singleTrack != null && likedHint == null) {
            val liked = account.isFavorite(singleTrack)
            wasLiked = liked
            isLiked = liked
        }
    }

    val isPureBlack = com.akshay.musicplayer.ui.theme.LocalIsPureBlack.current
    val sheetBg = if (isDarkMode) (if (isPureBlack) Color(0xFF121212) else Color(0xFF1A1A1A)) else Color(0xFFFFFFFF)
    val textPrimary = if (isDarkMode) Color.White else Color(0xFF1D1D1F)
    val textSecondary = if (isDarkMode) Color.White.copy(alpha = 0.5f) else Color(0xFF6E6E73)
    val cardBg = if (isDarkMode) Color.White.copy(alpha = 0.05f) else Color.Black.copy(alpha = 0.04f)

    if (showCreateDialog) {
        CreateOnlinePlaylistDialog(
            onDismiss = { showCreateDialog = false },
            onCreate = { name, desc ->
                viewModel.createOnlinePlaylist(name, desc) { newId ->
                    changes["online:$newId"] = true
                    pinnedKeys = pinnedKeys.orEmpty() + "online:$newId"
                }
                searchText = ""
                showCreateDialog = false
            },
            isDarkMode = isDarkMode
        )
    }

    val everyItem = remember(youtubeUserPlaylists, onlinePlaylists, offlinePlaylists, isYouTubeLoggedIn) {
        val youtube = if (isYouTubeLoggedIn) youtubeUserPlaylists.distinctBy { it.id } else emptyList()
        youtube.map { PlaylistItemWrapper.YouTube(it) } +
            onlinePlaylists.map { PlaylistItemWrapper.CustomOnline(it) } +
            offlinePlaylists.map { PlaylistItemWrapper.Local(it) }
    }

    suspend fun loadSaved(item: PlaylistItemWrapper) {
        if (item.key in saved) return
        val single = effectiveTracks.singleOrNull()
        saved[item.key] = single != null && viewModel.tracksOf(item).matching(single).isNotEmpty()
    }

    LaunchedEffect(Unit) {
        val onDevice = everyItem.filter { it !is PlaylistItemWrapper.YouTube }
        val single = effectiveTracks.singleOrNull()
        val found = coroutineScope {
            onDevice.map { item ->
                async { item.key to (single != null && viewModel.tracksOf(item).matching(single).isNotEmpty()) }
            }.awaitAll()
        }
        found.forEach { (key, inside) -> if (key !in saved) saved[key] = inside }
        pinnedKeys = pinnedKeys.orEmpty() + onDevice.map { it.key }.filter { saved[it] == true }
    }

    val userPins by viewModel.addSheetPins.collectAsState()
    val allItems = remember(everyItem, searchText, pinnedKeys, userPins) {
        val query = searchText.trim()
        everyItem
            .filter { it.name.contains(query, ignoreCase = true) }
            .sortedWith(
                compareByDescending<PlaylistItemWrapper> { it.key in userPins }
                    .thenByDescending { it.key in pinnedKeys.orEmpty() }
            )
    }

    fun saveChanges() {
        val wanted = everyItem.mapNotNull { item ->
            changes[item.key]?.takeIf { it != (saved[item.key] ?: false) }?.let { item to it }
        }
        onDismiss()
        val likedChange = isLiked?.takeIf { it != wasLiked }
        if (singleTrack != null && likedChange != null) {
            viewModel.viewModelScope.launch { account.setFavorite(singleTrack, likedChange) }
        }
        if (wanted.isEmpty()) return
        val appContext = context.applicationContext
        viewModel.viewModelScope.launch {
            val failed = wanted.filterNot { (item, included) -> viewModel.setInPlaylist(item, effectiveTracks, included) }
            val done = wanted - failed.toSet()
            fun describe(verb: String, items: List<PlaylistItemWrapper>): String? = when (items.size) {
                0 -> null
                1 -> "$verb \"${items.single().name}\""
                else -> "$verb ${items.size} playlists"
            }
            val message = listOfNotNull(
                describe("Added to", done.filter { it.second }.map { it.first }),
                describe("Removed from", done.filterNot { it.second }.map { it.first }),
                describe("Couldn't update", failed.map { it.first })
            ).joinToString(". ")
            Toast.makeText(appContext, message, Toast.LENGTH_SHORT).show()
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = sheetBg,
        shape = RoundedCornerShape(topStart = 20.dp, topEnd = 20.dp),
        dragHandle = {
            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Spacer(modifier = Modifier.height(12.dp))
                Box(
                    modifier = Modifier
                        .width(40.dp)
                        .height(4.dp)
                        .clip(RoundedCornerShape(2.dp))
                        .background(if (isDarkMode) Color.White.copy(alpha = 0.3f) else Color.Black.copy(alpha = 0.2f))
                )
                Spacer(modifier = Modifier.height(16.dp))
                Text(
                    text = "Add to Playlist",
                    color = textPrimary,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold
                )
                if (track != null) {
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = "${track.title} • ${track.artist}",
                        color = AccentOrange,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(horizontal = 24.dp)
                    )
                } else if (effectiveTracks.isNotEmpty()) {
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = "${effectiveTracks.size} tracks selected",
                        color = AccentOrange,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(horizontal = 24.dp)
                    )
                }
                Spacer(modifier = Modifier.height(14.dp))
            }
        }
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight(0.8f)
                .padding(horizontal = 20.dp)
                .padding(bottom = 20.dp)
        ) {
            OutlinedTextField(
                value = searchText,
                onValueChange = { searchText = it },
                singleLine = true,
                placeholder = { Text("Find a playlist", color = textSecondary) },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = null, tint = textSecondary) },
                trailingIcon = {
                    if (searchText.isNotEmpty()) {
                        IconButton(onClick = { searchText = "" }) {
                            Icon(Icons.Default.Close, contentDescription = "Clear search", tint = textSecondary)
                        }
                    }
                },
                shape = RoundedCornerShape(14.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = AccentOrange,
                    unfocusedBorderColor = textSecondary.copy(alpha = 0.3f),
                    cursorColor = AccentOrange,
                    focusedTextColor = textPrimary,
                    unfocusedTextColor = textPrimary
                ),
                modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp)
            )

            if (pinnedKeys == null) {
                Box(
                    modifier = Modifier.fillMaxWidth().weight(1f),
                    contentAlignment = Alignment.Center
                ) {
                    CircularProgressIndicator(color = AccentOrange)
                }
            } else {
                LazyColumn(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    if (searchText.isBlank()) {
                        item(key = "create") {
                            CreatePlaylistRow(
                                textPrimary = textPrimary,
                                onClick = { showCreateDialog = true }
                            )
                        }
                    }
                    val liked = isLiked
                    if (singleTrack != null && liked != null && searchText.isBlank()) {
                        item(key = "liked") {
                            LikedSongsChoiceRow(
                                checked = liked,
                                onCheckedChange = { isLiked = it },
                                cardBg = cardBg,
                                textPrimary = textPrimary
                            )
                        }
                    }
                    if (allItems.isEmpty()) {
                        item(key = "empty") {
                            Column(
                                modifier = Modifier.fillMaxWidth().padding(vertical = 32.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Filled.PlaylistAdd,
                                    contentDescription = null,
                                    tint = textSecondary,
                                    modifier = Modifier.size(40.dp)
                                )
                                Spacer(modifier = Modifier.height(8.dp))
                                Text(
                                    text = if (searchText.isNotBlank()) "No playlists match your search" else "No playlists yet",
                                    color = textSecondary,
                                    fontSize = 14.sp
                                )
                            }
                        }
                    }
                    items(allItems, key = { it.key }) { item ->
                        LaunchedEffect(item.key) { loadSaved(item) }
                        PlaylistChoiceRow(
                            item = item,
                            checked = changes[item.key] ?: saved[item.key] ?: false,
                            enabled = item.key in saved || item.key in changes,
                            onCheckedChange = { changes[item.key] = it },
                            isPinned = item.key in userPins,
                            onTogglePin = { viewModel.toggleAddSheetPin(item.key) },
                            viewModel = viewModel,
                            cardBg = cardBg,
                            textPrimary = textPrimary,
                            textSecondary = textSecondary
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(14.dp))
            Button(
                onClick = { saveChanges() },
                enabled = pinnedKeys != null,
                colors = ButtonDefaults.buttonColors(containerColor = AccentOrange, contentColor = Color.White),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth().height(48.dp)
            ) {
                Text("Done", fontSize = 15.sp, fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
private fun LikedSongsChoiceRow(
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    cardBg: Color,
    textPrimary: Color
) {
    val accent = com.akshay.musicplayer.ui.theme.LocalAccentColor.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(cardBg)
            .toggleable(value = checked, role = Role.Checkbox, onValueChange = onCheckedChange)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Box(
            modifier = Modifier
                .size(44.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(accent),
            contentAlignment = Alignment.Center
        ) {
            Icon(Icons.Default.Favorite, contentDescription = null, tint = Color.White, modifier = Modifier.size(20.dp))
        }
        Text(
            text = "Liked Songs",
            color = textPrimary,
            fontSize = 14.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.weight(1f)
        )
        Checkbox(
            checked = checked,
            onCheckedChange = null,
            colors = CheckboxDefaults.colors(checkedColor = accent, checkmarkColor = Color.White)
        )
    }
}

@Composable
private fun PlaylistChoiceRow(
    item: PlaylistItemWrapper,
    checked: Boolean,
    enabled: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    isPinned: Boolean,
    onTogglePin: () -> Unit,
    viewModel: PlayerViewModel,
    cardBg: Color,
    textPrimary: Color,
    textSecondary: Color
) {
    val tracksFlow = remember(item.key) {
        when (item) {
            is PlaylistItemWrapper.YouTube -> flowOf(emptyList())
            is PlaylistItemWrapper.CustomOnline -> viewModel.getOnlinePlaylistTracks(item.playlist.id)
            is PlaylistItemWrapper.Local -> viewModel.getPlaylistTracks(item.playlist.id)
        }
    }
    val tracks by tracksFlow.collectAsState(initial = emptyList())
    val songCount = if (tracks.size == 1) "1 song" else "${tracks.size} songs"
    val subtitle = when (item) {
        is PlaylistItemWrapper.YouTube -> item.playlist.subtitle.ifBlank { songCount }
        else -> songCount
    }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(cardBg)
            .toggleable(value = checked, enabled = enabled, role = Role.Checkbox, onValueChange = onCheckedChange)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        if (item is PlaylistItemWrapper.YouTube && !item.playlist.artworkUrl.isNullOrBlank()) {
            AsyncImage(
                model = item.playlist.artworkUrl,
                contentDescription = null,
                modifier = Modifier.size(44.dp).clip(RoundedCornerShape(10.dp))
            )
        } else {
            PlaylistCollageArt(
                tracks = tracks,
                modifier = Modifier.size(44.dp),
                cornerRadius = 10.dp,
                fallbackGradient = listOf(AccentOrange, AccentOrange.copy(alpha = 0.6f))
            )
        }

        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = item.name,
                color = textPrimary,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = subtitle,
                color = textSecondary,
                fontSize = 11.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }

        IconButton(onClick = onTogglePin, modifier = Modifier.size(36.dp)) {
            Icon(
                imageVector = if (isPinned) Icons.Filled.PushPin else Icons.Outlined.PushPin,
                contentDescription = if (isPinned) "Unpin ${item.name}" else "Pin ${item.name} to the top",
                tint = if (isPinned) AccentOrange else textSecondary.copy(alpha = 0.6f),
                modifier = Modifier.size(18.dp)
            )
        }

        Checkbox(
            checked = checked,
            onCheckedChange = null,
            enabled = enabled,
            colors = CheckboxDefaults.colors(
                checkedColor = AccentOrange,
                uncheckedColor = textSecondary,
                checkmarkColor = Color.White
            )
        )
    }
}

@Composable
private fun CreatePlaylistRow(textPrimary: Color, onClick: () -> Unit) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Box(
            modifier = Modifier
                .size(44.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(AccentOrange.copy(alpha = 0.18f)),
            contentAlignment = Alignment.Center
        ) {
            Icon(Icons.Default.Add, contentDescription = null, tint = AccentOrange)
        }
        Text(
            text = "New playlist",
            color = textPrimary,
            fontSize = 14.sp,
            fontWeight = FontWeight.SemiBold
        )
    }
}
