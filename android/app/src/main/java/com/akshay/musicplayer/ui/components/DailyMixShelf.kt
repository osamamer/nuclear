package com.akshay.musicplayer.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Shuffle
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.akshay.musicplayer.data.mixes.DailyMix

private val CARD_WIDTH = 156.dp

fun LazyListScope.dailyMixShelf(
    mixes: List<DailyMix>?,
    isBuilding: Boolean,
    accent: Color,
    textPrimary: Color,
    textSecondary: Color,
    placeholder: Color,
    onOpen: (Int) -> Unit,
    onPlay: (DailyMix) -> Unit,
    onRefresh: () -> Unit
) {
    if (mixes != null && mixes.isEmpty() && !isBuilding) return
    item(key = "daily_mixes_header") {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(start = 16.dp, end = 8.dp, top = 12.dp, bottom = 10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    "MADE FOR YOU",
                    color = accent,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 2.sp
                )
                Text("Daily mixes", color = textPrimary, fontSize = 21.sp, fontWeight = FontWeight.Bold)
                Text(
                    "Your songs plus ones like them. New every day.",
                    color = textSecondary,
                    fontSize = 12.sp
                )
            }
            IconButton(onClick = onRefresh, enabled = !isBuilding) {
                if (isBuilding) {
                    CircularProgressIndicator(color = accent, strokeWidth = 2.dp, modifier = Modifier.size(18.dp))
                } else {
                    Icon(Icons.Default.Refresh, contentDescription = "Remix", tint = textSecondary)
                }
            }
        }
    }
    item(key = "daily_mixes_row") {
        LazyRow(
            contentPadding = PaddingValues(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            if (mixes == null) {
                items(DAILY_MIX_PLACEHOLDERS) {
                    Box(
                        Modifier
                            .width(CARD_WIDTH)
                            .height(CARD_WIDTH)
                            .clip(RoundedCornerShape(12.dp))
                            .background(placeholder)
                    )
                }
            } else {
                itemsIndexed(mixes, key = { _, mix -> mix.id }) { index, mix ->
                    DailyMixCard(
                        mix = mix,
                        number = index + 1,
                        accent = accent,
                        textPrimary = textPrimary,
                        textSecondary = textSecondary,
                        onOpen = { onOpen(index) },
                        onPlay = { onPlay(mix) }
                    )
                }
            }
        }
    }
}

private val DAILY_MIX_PLACEHOLDERS = List(4) { it }

@Composable
private fun DailyMixCard(
    mix: DailyMix,
    number: Int,
    accent: Color,
    textPrimary: Color,
    textSecondary: Color,
    onOpen: () -> Unit,
    onPlay: () -> Unit
) {
    Column(
        modifier = Modifier
            .width(CARD_WIDTH)
            .clip(RoundedCornerShape(12.dp))
            .clickable(onClick = onOpen)
    ) {
        val palette = com.akshay.musicplayer.ui.utils.rememberPlaylistGradient(
            tracks = mix.entities,
            title = mix.id
        )
        val band = palette.first().toned(0.22f)
        Box(
            modifier = Modifier
                .size(CARD_WIDTH)
                .clip(RoundedCornerShape(12.dp))
        ) {
            PlaylistCollageArt(
                tracks = mix.entities,
                modifier = Modifier.fillMaxSize(),
                cornerRadius = 0.dp,
                thumbnailQuality = "Low (Fast)"
            )
            Box(
                Modifier
                    .fillMaxSize()
                    .background(
                        Brush.verticalGradient(
                            0f to Color.Transparent,
                            0.45f to Color.Transparent,
                            1f to band.copy(alpha = 0.95f)
                        )
                    )
            )
            Row(
                modifier = Modifier
                    .align(Alignment.BottomStart)
                    .fillMaxWidth()
                    .padding(start = 12.dp, end = 10.dp, bottom = 10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    "%02d".format(number),
                    color = Color.White,
                    fontSize = 34.sp,
                    lineHeight = 34.sp,
                    fontWeight = FontWeight.ExtraBold,
                    modifier = Modifier.weight(1f)
                )
                Box(
                    modifier = Modifier
                        .size(34.dp)
                        .clip(CircleShape)
                        .background(Color.White.copy(alpha = 0.22f))
                        .border(1.dp, Color.White.copy(alpha = 0.35f), CircleShape)
                        .clickable(onClick = onPlay),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        Icons.Default.PlayArrow,
                        contentDescription = "Play Daily Mix $number",
                        tint = Color.White,
                        modifier = Modifier.size(20.dp)
                    )
                }
            }
        }
        Spacer(Modifier.height(8.dp))
        Text(
            "Daily Mix $number",
            color = textPrimary,
            fontSize = 14.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            "${mix.artists.joinToString(", ")} and more",
            color = textSecondary,
            fontSize = 12.sp,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DailyMixSheet(
    mix: DailyMix,
    number: Int,
    accent: Color,
    sheetBg: Color,
    textPrimary: Color,
    textSecondary: Color,
    currentTrackId: Long?,
    onPlay: (startIndex: Int) -> Unit,
    onShuffle: () -> Unit,
    onDismiss: () -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val tracks = mix.entities
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = sheetBg,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp)
    ) {
        Column(Modifier.padding(horizontal = 20.dp).padding(bottom = 24.dp)) {
            Text("Daily Mix $number", color = textPrimary, fontSize = 22.sp, fontWeight = FontWeight.Bold)
            Text(
                "${tracks.size - mix.newCount} of yours · ${mix.newCount} new for you",
                color = textSecondary,
                fontSize = 13.sp
            )
            Spacer(Modifier.height(14.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Button(
                    onClick = { onPlay(0) },
                    colors = ButtonDefaults.buttonColors(containerColor = accent, contentColor = Color.White),
                    shape = RoundedCornerShape(50)
                ) {
                    Icon(Icons.Default.PlayArrow, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text("Play", fontWeight = FontWeight.Bold)
                }
                OutlinedButton(onClick = onShuffle, shape = RoundedCornerShape(50)) {
                    Icon(Icons.Default.Shuffle, contentDescription = null, tint = textPrimary)
                    Spacer(Modifier.width(6.dp))
                    Text("Shuffle", color = textPrimary)
                }
            }
            Spacer(Modifier.height(12.dp))
            LazyColumn(modifier = Modifier.heightIn(max = 460.dp)) {
                itemsIndexed(tracks, key = { index, track -> "${track.id}-$index" }) { index, track ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .clickable { onPlay(index) }
                            .padding(vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        SmartArtworkImage(
                            artworkUrl = track.artworkUrl ?: track.filePath,
                            contentDescription = null,
                            modifier = Modifier.size(44.dp).clip(RoundedCornerShape(8.dp))
                        )
                        Column(Modifier.weight(1f)) {
                            Text(
                                track.title,
                                color = if (track.id == currentTrackId) accent else textPrimary,
                                fontSize = 15.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(track.artist, color = textSecondary, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    }
                }
            }
        }
    }
}
