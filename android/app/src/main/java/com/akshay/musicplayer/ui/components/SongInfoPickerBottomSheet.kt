package com.akshay.musicplayer.ui.components

import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Album
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.akshay.musicplayer.domain.models.TrackEntity
import com.akshay.musicplayer.ui.theme.LocalAccentColor
import com.akshay.musicplayer.ui.viewmodel.PlayerViewModel

@Composable
fun SongInfoPickerHost(viewModel: PlayerViewModel, isDarkMode: Boolean) {
    val track by viewModel.songInfoTrack.collectAsState()
    track?.let { current ->
        SongInfoPickerBottomSheet(
            track = current,
            viewModel = viewModel,
            isDarkMode = isDarkMode,
            onDismiss = { viewModel.closeSongInfoPicker() }
        )
    }
}

private data class SongInfoResults(val loading: Boolean, val items: List<TrackEntity>)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SongInfoPickerBottomSheet(
    track: TrackEntity,
    viewModel: PlayerViewModel,
    isDarkMode: Boolean,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val keyboard = LocalSoftwareKeyboardController.current
    val accent = LocalAccentColor.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val sheetBg = if (isDarkMode) Color(0xFF1A1A1A) else Color(0xFFFBFBFC)
    val textPrimary = if (isDarkMode) Color.White else Color(0xFF111115)
    val textSecondary = if (isDarkMode) Color.White.copy(alpha = 0.6f) else Color(0xFF707078)
    val borderColor = if (isDarkMode) Color.White.copy(alpha = 0.10f) else Color.Black.copy(alpha = 0.10f)

    var draft by remember(track.id) { mutableStateOf(track.title) }
    var query by remember(track.id) { mutableStateOf(track.title) }
    var results by remember { mutableStateOf(SongInfoResults(loading = true, items = emptyList())) }
    var selected by remember { mutableStateOf<TrackEntity?>(null) }

    LaunchedEffect(query) {
        results = SongInfoResults(loading = true, items = emptyList())
        results = SongInfoResults(loading = false, items = viewModel.searchSongInfo(query))
    }

    fun search() {
        keyboard?.hide()
        selected = null
        query = draft
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = sheetBg,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight(0.92f)
                .padding(horizontal = 16.dp)
                .padding(bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Column {
                Text("Fix song info", color = textPrimary, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                Text(
                    "${track.title} · ${track.artist}",
                    color = textSecondary,
                    fontSize = 14.sp,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    "Pick the right song. Its title, artist and cover replace this one everywhere.",
                    color = textSecondary.copy(alpha = 0.75f),
                    fontSize = 12.sp
                )
            }

            OutlinedTextField(
                value = draft,
                onValueChange = { draft = it },
                singleLine = true,
                placeholder = { Text("Song title, optionally with the artist", color = textSecondary) },
                trailingIcon = {
                    IconButton(onClick = { search() }) {
                        Icon(Icons.Default.Search, contentDescription = "Search", tint = accent)
                    }
                },
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { search() }),
                shape = RoundedCornerShape(14.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = accent,
                    unfocusedBorderColor = borderColor,
                    cursorColor = accent,
                    focusedTextColor = textPrimary,
                    unfocusedTextColor = textPrimary
                ),
                modifier = Modifier.fillMaxWidth()
            )

            Box(modifier = Modifier.fillMaxWidth().weight(1f)) {
                when {
                    results.loading -> CircularProgressIndicator(
                        color = accent,
                        modifier = Modifier.align(Alignment.Center).size(32.dp)
                    )
                    results.items.isEmpty() -> Text(
                        "No songs found. Try another spelling or add the artist.",
                        color = textSecondary,
                        fontSize = 14.sp,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.align(Alignment.Center).padding(horizontal = 24.dp)
                    )
                    else -> LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(results.items, key = { "${it.id}:${it.filePath}" }) { candidate ->
                            SongInfoRow(
                                candidate = candidate,
                                isSelected = selected?.let { it.id == candidate.id && it.filePath == candidate.filePath } == true,
                                isOtherArtist = !candidate.artist.equals(track.artist, ignoreCase = true),
                                accent = accent,
                                textPrimary = textPrimary,
                                textSecondary = textSecondary,
                                borderColor = borderColor,
                                onSelect = { selected = candidate }
                            )
                        }
                    }
                }
            }

            Button(
                enabled = selected != null,
                onClick = {
                    val choice = selected ?: return@Button
                    viewModel.applySongInfo(track, choice)
                    Toast.makeText(context, "Now showing ${choice.title} by ${choice.artist}", Toast.LENGTH_SHORT).show()
                    onDismiss()
                },
                colors = ButtonDefaults.buttonColors(containerColor = accent, contentColor = Color.White),
                modifier = Modifier.fillMaxWidth().height(52.dp)
            ) {
                Text(
                    if (selected == null) "Pick a song above" else "Use this song",
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 16.sp
                )
            }
            TextButton(onClick = onDismiss, modifier = Modifier.align(Alignment.End)) {
                Text("Cancel", color = textSecondary)
            }
        }
    }
}

@Composable
private fun SongInfoRow(
    candidate: TrackEntity,
    isSelected: Boolean,
    isOtherArtist: Boolean,
    accent: Color,
    textPrimary: Color,
    textSecondary: Color,
    borderColor: Color,
    onSelect: () -> Unit
) {
    val shape = RoundedCornerShape(14.dp)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(if (isSelected) accent.copy(alpha = 0.12f) else Color.Transparent)
            .border(1.dp, if (isSelected) accent else borderColor, shape)
            .clickable(onClick = onSelect)
            .padding(10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Box(
            modifier = Modifier
                .size(60.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(borderColor),
            contentAlignment = Alignment.Center
        ) {
            if (!candidate.artworkUrl.isNullOrBlank()) {
                SmartArtworkImage(
                    artworkUrl = candidate.artworkUrl,
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    thumbnailQuality = "Low (Fast)",
                    modifier = Modifier.fillMaxSize()
                )
            } else {
                Icon(Icons.Default.Album, null, tint = textSecondary, modifier = Modifier.size(22.dp))
            }
        }
        Column(modifier = Modifier.weight(1f)) {
            Text(
                candidate.title,
                color = textPrimary,
                fontSize = 15.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                listOfNotNull(
                    candidate.artist.takeIf { it.isNotBlank() },
                    candidate.album.takeIf { it.isNotBlank() && it != "YouTube Music" }
                ).joinToString(" · "),
                color = textSecondary,
                fontSize = 13.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            if (isOtherArtist) {
                Text("Different artist", color = Color(0xFFFFA726), fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
            }
        }
        if (isSelected) {
            Icon(Icons.Default.Check, null, tint = accent, modifier = Modifier.size(20.dp))
        }
    }
}
