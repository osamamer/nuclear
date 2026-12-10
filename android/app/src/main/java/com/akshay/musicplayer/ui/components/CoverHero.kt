package com.akshay.musicplayer.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.min
import androidx.compose.ui.unit.sp

private val COVER_SHAPE = RoundedCornerShape(14.dp)

/** Shifts a colour to a given brightness, keeping its hue, so it can sit behind text or a white icon. */
fun Color.toned(value: Float, minSaturation: Float = 0f): Color {
    val hsv = FloatArray(3)
    android.graphics.Color.colorToHSV(toArgb(), hsv)
    hsv[1] = hsv[1].coerceAtLeast(minSaturation)
    hsv[2] = value
    return Color(android.graphics.Color.HSVToColor(hsv))
}

/**
 * Playlist / album header: the cover sits front and centre on a wash of its own colours,
 * with the play button growing out of its corner.
 */
@Composable
fun CoverHero(
    title: String,
    meta: String,
    description: String?,
    palette: List<Color>,
    background: Color,
    isDarkMode: Boolean,
    playEnabled: Boolean,
    onPlay: () -> Unit,
    topBar: @Composable RowScope.() -> Unit,
    modifier: Modifier = Modifier,
    belowTopBar: @Composable () -> Unit = {},
    cover: @Composable (Modifier) -> Unit
) {
    val primary = palette.firstOrNull() ?: Color(0xFF3A3A3A)
    val secondary = palette.getOrNull(1) ?: primary
    val textPrimary = if (isDarkMode) Color.White else Color(0xFF111115)
    val textSecondary = textPrimary.copy(alpha = 0.66f)
    val wash = if (isDarkMode) {
        listOf(primary.toned(0.52f), secondary.toned(0.30f).copy(alpha = 0.75f), background)
    } else {
        listOf(primary.copy(alpha = 0.42f), secondary.copy(alpha = 0.16f), background)
    }
    val playColor = primary.toned(if (isDarkMode) 0.78f else 0.62f, minSaturation = 0.45f)

    Box(modifier = modifier.fillMaxWidth()) {
        Box(
            Modifier
                .matchParentSize()
                .background(Brush.verticalGradient(wash))
        )
        Box(
            Modifier
                .matchParentSize()
                .background(
                    Brush.radialGradient(
                        colors = listOf(primary.copy(alpha = if (isDarkMode) 0.35f else 0.25f), Color.Transparent)
                    )
                )
        )
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .padding(bottom = 18.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
                content = topBar
            )
            belowTopBar()
            BoxWithConstraints(Modifier.fillMaxWidth().padding(top = 8.dp), contentAlignment = Alignment.Center) {
                val coverSize = min(maxWidth * 0.64f, 270.dp)
                Box(Modifier.size(coverSize)) {
                    cover(
                        Modifier
                            .fillMaxSize()
                            .shadow(28.dp, COVER_SHAPE, ambientColor = primary, spotColor = primary)
                            .clip(COVER_SHAPE)
                    )
                    Surface(
                        onClick = onPlay,
                        enabled = playEnabled,
                        shape = CircleShape,
                        color = playColor,
                        contentColor = Color.White,
                        border = BorderStroke(4.dp, background.copy(alpha = 0.9f)),
                        shadowElevation = 10.dp,
                        modifier = Modifier
                            .align(Alignment.BottomEnd)
                            .offset(x = 16.dp, y = 16.dp)
                            .size(64.dp)
                            .alpha(if (playEnabled) 1f else 0.5f)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                Icons.Default.PlayArrow,
                                contentDescription = "Play",
                                tint = Color.White,
                                modifier = Modifier.size(34.dp)
                            )
                        }
                    }
                }
            }
            Spacer(Modifier.height(30.dp))
            Text(
                text = title,
                color = textPrimary,
                fontSize = 26.sp,
                lineHeight = 31.sp,
                fontWeight = FontWeight.ExtraBold,
                textAlign = TextAlign.Center,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(horizontal = 28.dp)
            )
            if (meta.isNotBlank()) {
                Spacer(Modifier.height(6.dp))
                Text(
                    text = meta,
                    color = textSecondary,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    textAlign = TextAlign.Center,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(horizontal = 28.dp)
                )
            }
            if (!description.isNullOrBlank()) {
                Spacer(Modifier.height(6.dp))
                Text(
                    text = description,
                    color = textSecondary,
                    fontSize = 12.sp,
                    lineHeight = 16.sp,
                    textAlign = TextAlign.Center,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(horizontal = 32.dp)
                )
            }
        }
    }
}

@Composable
fun CoverArt(
    artworkUrl: String?,
    tracks: List<com.akshay.musicplayer.domain.models.TrackEntity>,
    palette: List<Color>,
    modifier: Modifier
) {
    if (!artworkUrl.isNullOrBlank()) {
        Box(modifier.background(palette.firstOrNull() ?: Color.DarkGray)) {
            SmartArtworkImage(
                artworkUrl = artworkUrl,
                contentDescription = null,
                modifier = Modifier.fillMaxSize(),
                thumbnailQuality = "Highest (1080p Maxres)"
            )
        }
    } else {
        PlaylistCollageArt(
            tracks = tracks,
            modifier = modifier,
            cornerRadius = 0.dp,
            fallbackGradient = palette
        )
    }
}
