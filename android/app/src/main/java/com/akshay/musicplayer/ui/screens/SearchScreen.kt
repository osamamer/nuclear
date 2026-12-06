package com.akshay.musicplayer.ui.screens

import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.MusicNote
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.akshay.musicplayer.data.db.OnlinePlaylistEntity
import com.akshay.musicplayer.data.db.PlaylistEntity
import com.akshay.musicplayer.data.remote.innertube.InnerTubeArtist
import com.akshay.musicplayer.data.remote.innertube.InnerTubePlaylist
import com.akshay.musicplayer.domain.models.TrackEntity
import com.akshay.musicplayer.ui.components.NowPlayingBars
import com.akshay.musicplayer.ui.components.SmartArtworkImage
import com.akshay.musicplayer.ui.components.SwipeToQueue
import com.akshay.musicplayer.ui.theme.LocalAccentColor
import com.akshay.musicplayer.ui.viewmodel.PlayerViewModel
import com.akshay.musicplayer.ui.viewmodel.managers.SearchCategory

private const val SONG_PREVIEW_COUNT = 4

private data class SearchColors(
    val background: Color,
    val text: Color,
    val subtext: Color,
    val surface: Color,
    val accent: Color
)

@Composable
fun SearchScreen(
    viewModel: PlayerViewModel,
    isDarkMode: Boolean,
    background: Color,
    onClose: () -> Unit,
    onOpenArtist: (InnerTubeArtist) -> Unit,
    onOpenAlbumOrPlaylist: (InnerTubePlaylist) -> Unit,
    onOpenLocalPlaylist: (PlaylistEntity) -> Unit,
    onOpenNuclearPlaylist: (OnlinePlaylistEntity) -> Unit,
    onAddToPlaylist: (TrackEntity) -> Unit
) {
    val query by viewModel.searchQuery.collectAsState()
    val category by viewModel.searchCategory.collectAsState()
    val isSearching by viewModel.isSearchingOnline.collectAsState()
    val songs by viewModel.searchResults.collectAsState()
    val artists by viewModel.artistResults.collectAsState()
    val albums by viewModel.albumResults.collectAsState()
    val onlinePlaylists by viewModel.playlistResults.collectAsState()
    val history by viewModel.searchHistory.collectAsState()
    val localPlaylists by viewModel.playlists.collectAsState()
    val nuclearPlaylists by viewModel.onlinePlaylists.collectAsState()
    val text = if (isDarkMode) Color.White else Color(0xFF111115)
    val colors = SearchColors(
        background = background,
        text = text,
        subtext = text.copy(alpha = 0.58f),
        surface = text.copy(alpha = 0.07f),
        accent = LocalAccentColor.current
    )
    val normalizedQuery = query.trim()
    val ownLocal = remember(localPlaylists, normalizedQuery) {
        if (normalizedQuery.isEmpty()) emptyList()
        else localPlaylists.filter { it.name.contains(normalizedQuery, ignoreCase = true) }
    }
    val ownNuclear = remember(nuclearPlaylists, normalizedQuery) {
        if (normalizedQuery.isEmpty()) emptyList()
        else nuclearPlaylists.filter { it.name.contains(normalizedQuery, ignoreCase = true) }
    }
    val keyboard = LocalSoftwareKeyboardController.current
    val focusManager = LocalFocusManager.current
    val hideKeyboard: () -> Unit = {
        keyboard?.hide()
        focusManager.clearFocus()
    }
    val hideKeyboardOnScroll = remember(keyboard, focusManager) {
        object : NestedScrollConnection {
            override fun onPreScroll(available: Offset, source: NestedScrollSource): Offset {
                if (source == NestedScrollSource.UserInput && available.y != 0f) hideKeyboard()
                return Offset.Zero
            }
        }
    }
    val pick: (() -> Unit) -> Unit = { action ->
        hideKeyboard()
        viewModel.rememberSearch()
        action()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background)
            .statusBarsPadding()
    ) {
        SearchField(
            query = query,
            colors = colors,
            onQueryChange = viewModel::setSearchQuery,
            onSubmit = {
                hideKeyboard()
                viewModel.rememberSearch()
            },
            onClose = onClose
        )
        if (normalizedQuery.isEmpty()) {
            SearchHistory(
                history = history,
                colors = colors,
                onPick = { entry ->
                    hideKeyboard()
                    viewModel.setSearchQuery(entry)
                },
                onForget = viewModel::forgetSearch,
                onClear = viewModel::clearSearchHistory
            )
            return@Column
        }
        CategoryChips(
            selected = category,
            isSearching = isSearching,
            colors = colors,
            onSelect = viewModel::setSearchCategory
        )
        val hasOwnPlaylists = ownLocal.isNotEmpty() || ownNuclear.isNotEmpty()
        val hasResults = when (category) {
            SearchCategory.ALL -> songs.isNotEmpty() || artists.isNotEmpty() || albums.isNotEmpty() ||
                onlinePlaylists.isNotEmpty() || hasOwnPlaylists
            SearchCategory.SONGS -> songs.isNotEmpty()
            SearchCategory.ARTISTS -> artists.isNotEmpty()
            SearchCategory.ALBUMS -> albums.isNotEmpty()
            SearchCategory.PLAYLISTS -> onlinePlaylists.isNotEmpty() || hasOwnPlaylists
        }
        if (!hasResults) {
            Box(Modifier.fillMaxWidth().padding(top = 64.dp), contentAlignment = Alignment.Center) {
                if (isSearching) {
                    CircularProgressIndicator(color = colors.accent, strokeWidth = 2.dp, modifier = Modifier.size(28.dp))
                } else {
                    Text("Nothing found for \"$normalizedQuery\"", color = colors.subtext, fontSize = 14.sp)
                }
            }
            return@Column
        }

        val onSong: (TrackEntity) -> Unit = { track -> pick { viewModel.playTrack(track) } }
        val onArtist: (InnerTubeArtist) -> Unit = { artist -> pick { onOpenArtist(artist) } }
        val onCollection: (InnerTubePlaylist) -> Unit = { item -> pick { onOpenAlbumOrPlaylist(item) } }

        LazyColumn(
            modifier = Modifier.fillMaxSize().nestedScroll(hideKeyboardOnScroll),
            contentPadding = PaddingValues(bottom = 150.dp)
        ) {
            when (category) {
                SearchCategory.ALL -> {
                    if (songs.isNotEmpty()) {
                        sectionHeader("Songs", colors, showAll = songs.size > SONG_PREVIEW_COUNT) {
                            viewModel.setSearchCategory(SearchCategory.SONGS)
                        }
                        songRows(songs.take(SONG_PREVIEW_COUNT), viewModel, colors, onSong, onAddToPlaylist)
                    }
                    if (artists.isNotEmpty()) {
                        sectionHeader("Artists", colors, showAll = artists.size > 6) {
                            viewModel.setSearchCategory(SearchCategory.ARTISTS)
                        }
                        item(key = "artists_row") {
                            LazyRow(
                                contentPadding = PaddingValues(horizontal = 16.dp),
                                horizontalArrangement = Arrangement.spacedBy(14.dp)
                            ) {
                                items(artists.take(10), key = { it.id }) { artist ->
                                    ArtistCard(artist, colors) { onArtist(artist) }
                                }
                            }
                        }
                    }
                    if (albums.isNotEmpty()) {
                        sectionHeader("Albums", colors, showAll = albums.size > 6) {
                            viewModel.setSearchCategory(SearchCategory.ALBUMS)
                        }
                        item(key = "albums_row") {
                            LazyRow(
                                contentPadding = PaddingValues(horizontal = 16.dp),
                                horizontalArrangement = Arrangement.spacedBy(14.dp)
                            ) {
                                items(albums.take(10), key = { it.id }) { album ->
                                    CollectionCard(album.title, album.subtitle, album.artworkUrl, colors) { onCollection(album) }
                                }
                            }
                        }
                    }
                    if (hasOwnPlaylists || onlinePlaylists.isNotEmpty()) {
                        sectionHeader("Playlists", colors, showAll = onlinePlaylists.size > 6) {
                            viewModel.setSearchCategory(SearchCategory.PLAYLISTS)
                        }
                        item(key = "playlists_row") {
                            LazyRow(
                                contentPadding = PaddingValues(horizontal = 16.dp),
                                horizontalArrangement = Arrangement.spacedBy(14.dp)
                            ) {
                                items(ownNuclear, key = { "nuclear_${it.id}" }) { playlist ->
                                    CollectionCard(playlist.name, "Your playlist", playlist.artworkUrl, colors) {
                                        pick { onOpenNuclearPlaylist(playlist) }
                                    }
                                }
                                items(ownLocal, key = { "local_${it.id}" }) { playlist ->
                                    CollectionCard(playlist.name, "Your playlist", null, colors) {
                                        pick { onOpenLocalPlaylist(playlist) }
                                    }
                                }
                                items(onlinePlaylists.take(10), key = { "online_${it.id}" }) { playlist ->
                                    CollectionCard(playlist.title, playlist.subtitle, playlist.artworkUrl, colors) {
                                        onCollection(playlist)
                                    }
                                }
                            }
                        }
                    }
                }
                SearchCategory.SONGS -> songRows(songs, viewModel, colors, onSong, onAddToPlaylist)
                SearchCategory.ARTISTS -> items(artists, key = { it.id }) { artist ->
                    ListRow(
                        title = artist.name,
                        subtitle = if (artist.subscribers.isNotBlank()) "Artist · ${artist.subscribers}" else "Artist",
                        artworkUrl = artist.thumbnailUrl,
                        circular = true,
                        colors = colors,
                        onClick = { onArtist(artist) }
                    )
                }
                SearchCategory.ALBUMS -> items(albums, key = { it.id }) { album ->
                    ListRow(album.title, album.subtitle, album.artworkUrl, false, colors) { onCollection(album) }
                }
                SearchCategory.PLAYLISTS -> {
                    items(ownNuclear, key = { "nuclear_${it.id}" }) { playlist ->
                        ListRow(playlist.name, "Your playlist", playlist.artworkUrl, false, colors) {
                            pick { onOpenNuclearPlaylist(playlist) }
                        }
                    }
                    items(ownLocal, key = { "local_${it.id}" }) { playlist ->
                        ListRow(playlist.name, "Your playlist", null, false, colors) {
                            pick { onOpenLocalPlaylist(playlist) }
                        }
                    }
                    items(onlinePlaylists, key = { "online_${it.id}" }) { playlist ->
                        ListRow(playlist.title, playlist.subtitle, playlist.artworkUrl, false, colors) { onCollection(playlist) }
                    }
                }
            }
        }
    }
}

@Composable
private fun SearchField(
    query: String,
    colors: SearchColors,
    onQueryChange: (String) -> Unit,
    onSubmit: () -> Unit,
    onClose: () -> Unit
) {
    val focusRequester = remember { FocusRequester() }
    LaunchedEffect(Unit) { focusRequester.requestFocus() }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(64.dp)
            .padding(start = 4.dp, end = 16.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        IconButton(onClick = onClose) {
            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Close search", tint = colors.text)
        }
        Row(
            modifier = Modifier
                .weight(1f)
                .height(46.dp)
                .clip(RoundedCornerShape(50))
                .background(colors.surface)
                .padding(start = 16.dp, end = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Icon(Icons.Default.Search, contentDescription = null, tint = colors.subtext, modifier = Modifier.size(20.dp))
            BasicTextField(
                value = query,
                onValueChange = onQueryChange,
                textStyle = TextStyle(color = colors.text, fontSize = 16.sp),
                singleLine = true,
                cursorBrush = SolidColor(colors.accent),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { onSubmit() }),
                modifier = Modifier.weight(1f).focusRequester(focusRequester),
                decorationBox = { inner ->
                    Box {
                        if (query.isEmpty()) {
                            Text("Songs, artists, albums, playlists", color = colors.subtext, fontSize = 16.sp, maxLines = 1)
                        }
                        inner()
                    }
                }
            )
            if (query.isNotEmpty()) {
                IconButton(onClick = { onQueryChange("") }, modifier = Modifier.size(38.dp)) {
                    Icon(Icons.Default.Close, contentDescription = "Clear search", tint = colors.subtext, modifier = Modifier.size(18.dp))
                }
            }
        }
    }
}

@Composable
private fun SearchHistory(
    history: List<String>,
    colors: SearchColors,
    onPick: (String) -> Unit,
    onForget: (String) -> Unit,
    onClear: () -> Unit
) {
    if (history.isEmpty()) {
        Text(
            "Your recent searches will show up here.",
            color = colors.subtext,
            fontSize = 14.sp,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth().padding(top = 56.dp, start = 32.dp, end = 32.dp)
        )
        return
    }
    LazyColumn(contentPadding = PaddingValues(bottom = 150.dp)) {
        item(key = "history_header") {
            Row(
                modifier = Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp, top = 8.dp, bottom = 4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("Recent searches", color = colors.text, fontSize = 17.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Text(
                    "Clear",
                    color = colors.subtext,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .clickable(onClick = onClear)
                        .padding(horizontal = 12.dp, vertical = 6.dp)
                )
            }
        }
        items(history, key = { it }) { entry ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { onPick(entry) }
                    .padding(start = 20.dp, end = 8.dp, top = 2.dp, bottom = 2.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(Icons.Default.History, contentDescription = null, tint = colors.subtext, modifier = Modifier.size(20.dp))
                Spacer(Modifier.width(16.dp))
                Text(entry, color = colors.text, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                IconButton(onClick = { onForget(entry) }) {
                    Icon(Icons.Default.Close, contentDescription = "Remove $entry", tint = colors.subtext, modifier = Modifier.size(18.dp))
                }
            }
        }
    }
}

@Composable
private fun CategoryChips(
    selected: SearchCategory,
    isSearching: Boolean,
    colors: SearchColors,
    onSelect: (SearchCategory) -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(bottom = 6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        LazyRow(
            modifier = Modifier.weight(1f),
            contentPadding = PaddingValues(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            items(SearchCategory.entries) { entry ->
                val isSelected = entry == selected
                Text(
                    text = entry.label,
                    color = if (isSelected) Color.White else colors.text,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .background(if (isSelected) colors.accent else colors.surface)
                        .clickable { onSelect(entry) }
                        .padding(horizontal = 16.dp, vertical = 8.dp)
                )
            }
        }
        if (isSearching) {
            CircularProgressIndicator(
                color = colors.accent,
                strokeWidth = 2.dp,
                modifier = Modifier.padding(end = 16.dp).size(16.dp)
            )
        }
    }
}

private fun LazyListScope.sectionHeader(title: String, colors: SearchColors, showAll: Boolean, onShowAll: () -> Unit) {
    item(key = "header_$title") {
        Row(
            modifier = Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp, top = 18.dp, bottom = 8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(title, color = colors.text, fontSize = 19.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
            if (showAll) {
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(50))
                        .clickable(onClick = onShowAll)
                        .padding(start = 12.dp, end = 6.dp, top = 6.dp, bottom = 6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Show all", color = colors.subtext, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                    Icon(Icons.Default.ChevronRight, contentDescription = null, tint = colors.subtext, modifier = Modifier.size(18.dp))
                }
            }
        }
    }
}

private fun LazyListScope.songRows(
    songs: List<TrackEntity>,
    viewModel: PlayerViewModel,
    colors: SearchColors,
    onPlay: (TrackEntity) -> Unit,
    onAddToPlaylist: (TrackEntity) -> Unit
) {
    items(songs, key = { "song_${it.id}" }) { track ->
        SongRow(track, viewModel, colors, onPlay = { onPlay(track) }, onAddToPlaylist = { onAddToPlaylist(track) })
    }
}

@Composable
private fun SongRow(
    track: TrackEntity,
    viewModel: PlayerViewModel,
    colors: SearchColors,
    onPlay: () -> Unit,
    onAddToPlaylist: () -> Unit
) {
    val context = LocalContext.current
    val playback by viewModel.playbackState.collectAsState()
    val isCurrent = playback.currentTrackId == track.id
    var showMenu by remember { mutableStateOf(false) }
    SwipeToQueue(onAddToQueue = { viewModel.addToQueue(track) }, trackTitle = track.title) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(colors.background)
                .clickable(onClick = onPlay)
                .padding(start = 20.dp, end = 4.dp, top = 6.dp, bottom = 6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(Modifier.size(48.dp).clip(RoundedCornerShape(8.dp)).background(colors.surface), contentAlignment = Alignment.Center) {
                SmartArtworkImage(
                    artworkUrl = track.artworkUrl ?: "content://media/external/audio/albumart/${track.albumId}",
                    contentDescription = null,
                    modifier = Modifier.fillMaxSize(),
                    thumbnailQuality = "Low (Fast)"
                )
                if (isCurrent) {
                    Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.45f)), contentAlignment = Alignment.Center) {
                        NowPlayingBars(color = Color.White, isPlaying = playback.isPlaying, size = 18.dp)
                    }
                }
            }
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    track.title,
                    color = if (isCurrent) colors.accent else colors.text,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    listOf(if (track.isVideo) "Video" else "Song", track.artist).joinToString(" · "),
                    color = colors.subtext,
                    fontSize = 13.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Box {
                IconButton(onClick = { showMenu = true }) {
                    Icon(Icons.Default.MoreVert, contentDescription = "Options", tint = colors.subtext, modifier = Modifier.size(20.dp))
                }
                DropdownMenu(expanded = showMenu, onDismissRequest = { showMenu = false }) {
                    DropdownMenuItem(
                        text = { Text("Play next") },
                        onClick = {
                            showMenu = false
                            viewModel.playNext(track)
                            Toast.makeText(context, "Playing next: \"${track.title}\"", Toast.LENGTH_SHORT).show()
                        }
                    )
                    DropdownMenuItem(
                        text = { Text("Add to queue") },
                        onClick = {
                            showMenu = false
                            viewModel.addToQueue(track)
                            Toast.makeText(context, "Added to queue: \"${track.title}\"", Toast.LENGTH_SHORT).show()
                        }
                    )
                    DropdownMenuItem(
                        text = { Text("Add to playlist") },
                        onClick = {
                            showMenu = false
                            onAddToPlaylist()
                        }
                    )
                    DropdownMenuItem(
                        text = { Text("Go to artist") },
                        onClick = {
                            showMenu = false
                            viewModel.openArtistForTrack(track)
                        }
                    )
                }
            }
        }
    }
}

@Composable
private fun ArtistCard(artist: InnerTubeArtist, colors: SearchColors, onClick: () -> Unit) {
    Column(
        modifier = Modifier
            .width(112.dp)
            .clip(RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
            .padding(vertical = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Box(
            Modifier.size(104.dp).clip(CircleShape).background(colors.surface),
            contentAlignment = Alignment.Center
        ) {
            if (artist.thumbnailUrl.isNullOrBlank()) {
                Icon(Icons.Default.Person, contentDescription = null, tint = colors.subtext, modifier = Modifier.size(40.dp))
            } else {
                SmartArtworkImage(artworkUrl = artist.thumbnailUrl, contentDescription = artist.name, modifier = Modifier.fillMaxSize())
            }
        }
        Spacer(Modifier.height(8.dp))
        Text(
            artist.name,
            color = colors.text,
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            textAlign = TextAlign.Center
        )
        Text("Artist", color = colors.subtext, fontSize = 12.sp)
    }
}

@Composable
private fun CollectionCard(title: String, subtitle: String, artworkUrl: String?, colors: SearchColors, onClick: () -> Unit) {
    Column(
        modifier = Modifier
            .width(140.dp)
            .clip(RoundedCornerShape(10.dp))
            .clickable(onClick = onClick)
    ) {
        Box(
            Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(10.dp)).background(colors.surface),
            contentAlignment = Alignment.Center
        ) {
            if (artworkUrl.isNullOrBlank()) {
                Icon(Icons.Default.MusicNote, contentDescription = null, tint = colors.subtext, modifier = Modifier.size(36.dp))
            } else {
                SmartArtworkImage(artworkUrl = artworkUrl, contentDescription = title, modifier = Modifier.fillMaxSize())
            }
        }
        Spacer(Modifier.height(8.dp))
        Text(title, color = colors.text, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (subtitle.isNotBlank()) {
            Text(subtitle, color = colors.subtext, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
private fun ListRow(
    title: String,
    subtitle: String,
    artworkUrl: String?,
    circular: Boolean,
    colors: SearchColors,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 20.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        val shape = if (circular) CircleShape else RoundedCornerShape(8.dp)
        Box(Modifier.size(52.dp).clip(shape).background(colors.surface), contentAlignment = Alignment.Center) {
            if (artworkUrl.isNullOrBlank()) {
                Icon(
                    if (circular) Icons.Default.Person else Icons.Default.MusicNote,
                    contentDescription = null,
                    tint = colors.subtext,
                    modifier = Modifier.size(24.dp)
                )
            } else {
                SmartArtworkImage(artworkUrl = artworkUrl, contentDescription = title, modifier = Modifier.fillMaxSize(), thumbnailQuality = "Low (Fast)")
            }
        }
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(title, color = colors.text, fontSize = 15.sp, fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (subtitle.isNotBlank()) {
                Text(subtitle, color = colors.subtext, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}
