package com.akshay.musicplayer.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * The seek bar from the desktop app and the web remote: a bordered bar with a hard shadow,
 * filled up to the playing position, with the elapsed and remaining time written inside it.
 */
@Composable
fun WebSeekBar(
    positionMs: Long,
    durationMs: Long,
    accent: Color,
    isDarkMode: Boolean,
    onSeek: (Long) -> Unit,
    modifier: Modifier = Modifier
) {
    var dragFraction by remember { mutableStateOf<Float?>(null) }
    var widthPx by remember { mutableFloatStateOf(1f) }
    val safeDuration = durationMs.coerceAtLeast(1L)
    val fraction = dragFraction ?: (positionMs.toFloat() / safeDuration).coerceIn(0f, 1f)
    val shownPosition = (fraction * safeDuration).toLong()

    val shape = RoundedCornerShape(6.dp)
    val border = if (isDarkMode) Color(0xFF000000) else Color(0xFF111115)
    val track = if (isDarkMode) Color(0xFF2A2A33) else Color(0xFFE6E6EA)
    val textOnTrack = if (isDarkMode) Color.White else Color(0xFF111115)

    fun fractionAt(x: Float) = (x / widthPx).coerceIn(0f, 1f)

    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(26.dp)
            .semantics { contentDescription = "Seek bar" }
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(22.dp)
                .offset(x = 3.dp, y = 3.dp)
                .clip(shape)
                .background(Color.Black)
        )
        BoxWithConstraints(
            modifier = Modifier
                .fillMaxWidth()
                .height(22.dp)
                .clip(shape)
                .background(track)
                .border(2.dp, border, shape)
                .pointerInput(safeDuration) {
                    widthPx = size.width.toFloat().coerceAtLeast(1f)
                    detectTapGestures { offset -> onSeek((fractionAt(offset.x) * safeDuration).toLong()) }
                }
                .pointerInput(safeDuration) {
                    widthPx = size.width.toFloat().coerceAtLeast(1f)
                    detectHorizontalDragGestures(
                        onDragStart = { offset -> dragFraction = fractionAt(offset.x) },
                        onDragEnd = {
                            dragFraction?.let { onSeek((it * safeDuration).toLong()) }
                            dragFraction = null
                        },
                        onDragCancel = { dragFraction = null },
                        onHorizontalDrag = { change, _ -> dragFraction = fractionAt(change.position.x) }
                    )
                }
        ) {
            Box(
                modifier = Modifier
                    .fillMaxHeight()
                    .fillMaxWidth(fraction)
                    .background(accent)
            )
            val timeStyle = TextStyle(
                color = textOnTrack,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                fontFeatureSettings = "tnum"
            )
            Box(modifier = Modifier.fillMaxSize().padding(horizontal = 8.dp)) {
                Text(
                    text = formatSeekTime(shownPosition),
                    style = timeStyle.copy(color = if (fraction > 0.08f) Color.White else textOnTrack),
                    modifier = Modifier.align(Alignment.CenterStart)
                )
                Text(
                    text = "-" + formatSeekTime((safeDuration - shownPosition).coerceAtLeast(0L)),
                    style = timeStyle.copy(color = if (fraction > 0.92f) Color.White else textOnTrack),
                    modifier = Modifier.align(Alignment.CenterEnd)
                )
            }
        }
    }
}

private fun formatSeekTime(ms: Long): String {
    val totalSeconds = ms / 1000
    return "%d:%02d".format(totalSeconds / 60, totalSeconds % 60)
}
