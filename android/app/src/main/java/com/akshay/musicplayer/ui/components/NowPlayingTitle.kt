package com.akshay.musicplayer.ui.components

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp

@Composable
fun NowPlayingTitle(
    title: String,
    isCurrent: Boolean,
    isPlaying: Boolean,
    accent: Color,
    textColor: Color,
    fontSize: TextUnit,
    fontWeight: FontWeight,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Text(
            text = title,
            color = if (isCurrent) accent else textColor,
            fontSize = fontSize,
            fontWeight = if (isCurrent) FontWeight.SemiBold else fontWeight,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f, fill = false)
        )
        if (isCurrent) {
            NowPlayingBars(
                color = accent,
                isPlaying = isPlaying,
                size = 12.dp,
                modifier = Modifier.semantics { contentDescription = "Now playing" }
            )
        }
    }
}

fun Modifier.nowPlayingRing(isCurrent: Boolean, accent: Color, shape: Shape): Modifier =
    (if (isCurrent) this.border(2.dp, accent, shape) else this).padding(3.dp)
