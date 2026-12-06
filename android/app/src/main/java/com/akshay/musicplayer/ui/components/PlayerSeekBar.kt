package com.akshay.musicplayer.ui.components

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

@Composable
fun PlayerSeekBar(
    positionMs: Long,
    durationMs: Long,
    accent: Color,
    isDarkMode: Boolean,
    onSeek: (Long) -> Unit,
    modifier: Modifier = Modifier
) {
    var dragFraction by remember { mutableStateOf<Float?>(null) }
    val safeDuration = durationMs.coerceAtLeast(1L)
    val fraction = dragFraction ?: (positionMs.toFloat() / safeDuration).coerceIn(0f, 1f)
    val shownPosition = (fraction * safeDuration).toLong()
    val thumbScale by animateFloatAsState(
        targetValue = if (dragFraction != null) 1.3f else 1f,
        label = "thumbScale"
    )

    val inactive = if (isDarkMode) Color.White.copy(alpha = 0.18f) else Color.Black.copy(alpha = 0.14f)
    val timeColor = if (isDarkMode) Color.White.copy(alpha = 0.6f) else Color(0xFF6E6E73)

    Column(modifier = modifier.fillMaxWidth()) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(36.dp)
                .semantics { contentDescription = "Seek bar" }
                .pointerInput(safeDuration) {
                    detectTapGestures { offset ->
                        onSeek(((offset.x / size.width).coerceIn(0f, 1f) * safeDuration).toLong())
                    }
                }
                .pointerInput(safeDuration) {
                    detectHorizontalDragGestures(
                        onDragStart = { offset -> dragFraction = (offset.x / size.width).coerceIn(0f, 1f) },
                        onDragEnd = {
                            dragFraction?.let { onSeek((it * safeDuration).toLong()) }
                            dragFraction = null
                        },
                        onDragCancel = { dragFraction = null },
                        onHorizontalDrag = { change, _ ->
                            dragFraction = (change.position.x / size.width).coerceIn(0f, 1f)
                        }
                    )
                }
        ) {
            Canvas(modifier = Modifier.fillMaxWidth().height(36.dp)) {
                val centerY = size.height / 2
                val stroke = 4.dp.toPx()
                val thumbRadius = 7.dp.toPx() * thumbScale
                val start = thumbRadius
                val end = size.width - thumbRadius
                val thumbX = start + (end - start) * fraction
                drawLine(
                    color = inactive,
                    start = Offset(start, centerY),
                    end = Offset(end, centerY),
                    strokeWidth = stroke,
                    cap = StrokeCap.Round
                )
                drawLine(
                    color = accent,
                    start = Offset(start, centerY),
                    end = Offset(thumbX, centerY),
                    strokeWidth = stroke,
                    cap = StrokeCap.Round
                )
                drawCircle(accent, radius = thumbRadius, center = Offset(thumbX, centerY))
            }
        }
        Box(modifier = Modifier.fillMaxWidth().padding(horizontal = 2.dp)) {
            val timeStyle = TextStyle(
                color = timeColor,
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                fontFeatureSettings = "tnum"
            )
            Text(formatSeekTime(shownPosition), style = timeStyle, modifier = Modifier.align(Alignment.CenterStart))
            Text(formatSeekTime(safeDuration), style = timeStyle, modifier = Modifier.align(Alignment.CenterEnd))
        }
    }
}

private fun formatSeekTime(ms: Long): String {
    val totalSeconds = ms / 1000
    return "%d:%02d".format(totalSeconds / 60, totalSeconds % 60)
}
