package com.akshay.musicplayer.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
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
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.PI
import kotlin.math.sin

/**
 * A wavy seek bar like the one in recent Android versions: the played part is a gently moving wave,
 * the rest is a thin flat line, and the thumb is a rounded vertical bar. The wave flattens while paused.
 */
@Composable
fun WavySeekBar(
    positionMs: Long,
    durationMs: Long,
    accent: Color,
    isDarkMode: Boolean,
    onSeek: (Long) -> Unit,
    modifier: Modifier = Modifier,
    isPlaying: Boolean = true
) {
    var dragFraction by remember { mutableStateOf<Float?>(null) }
    val safeDuration = durationMs.coerceAtLeast(1L)
    val fraction = dragFraction ?: (positionMs.toFloat() / safeDuration).coerceIn(0f, 1f)
    val shownPosition = (fraction * safeDuration).toLong()

    val phase by rememberInfiniteTransition(label = "wave").animateFloat(
        initialValue = 0f,
        targetValue = (2 * PI).toFloat(),
        animationSpec = infiniteRepeatable(tween(1600, easing = LinearEasing), RepeatMode.Restart),
        label = "wavePhase"
    )
    val amplitudeScale by animateFloatAsState(
        targetValue = if (isPlaying && dragFraction == null) 1f else 0f,
        animationSpec = tween(400),
        label = "waveAmplitude"
    )
    val thumbHeightScale by animateFloatAsState(
        targetValue = if (dragFraction != null) 1.25f else 1f,
        label = "thumbHeight"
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
                val thumbWidth = 5.dp.toPx()
                val gap = 5.dp.toPx()
                val thumbX = (size.width * fraction).coerceIn(thumbWidth / 2, size.width - thumbWidth / 2)
                val amplitude = 3.5.dp.toPx() * amplitudeScale
                val wavelength = 34.dp.toPx()

                val waveEnd = (thumbX - gap - thumbWidth / 2).coerceAtLeast(0f)
                if (waveEnd > stroke / 2) {
                    val path = Path()
                    var x = stroke / 2
                    path.moveTo(x, centerY + amplitude * sin(x / wavelength * 2 * PI.toFloat() - phase))
                    while (x < waveEnd) {
                        x = (x + 2f).coerceAtMost(waveEnd)
                        path.lineTo(x, centerY + amplitude * sin(x / wavelength * 2 * PI.toFloat() - phase))
                    }
                    drawPath(path, accent, style = Stroke(width = stroke, cap = StrokeCap.Round))
                }

                val restStart = thumbX + gap + thumbWidth / 2
                if (restStart < size.width - stroke / 2) {
                    drawLine(
                        color = inactive,
                        start = Offset(restStart, centerY),
                        end = Offset(size.width - stroke / 2, centerY),
                        strokeWidth = stroke,
                        cap = StrokeCap.Round
                    )
                    drawCircle(accent, radius = stroke / 2, center = Offset(size.width - stroke / 2, centerY))
                }

                val thumbHeight = 22.dp.toPx() * thumbHeightScale
                drawRoundRect(
                    color = accent,
                    topLeft = Offset(thumbX - thumbWidth / 2, centerY - thumbHeight / 2),
                    size = Size(thumbWidth, thumbHeight),
                    cornerRadius = CornerRadius(thumbWidth / 2, thumbWidth / 2)
                )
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
