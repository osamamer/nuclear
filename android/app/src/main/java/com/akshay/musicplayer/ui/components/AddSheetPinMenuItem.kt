package com.akshay.musicplayer.ui.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PushPin
import androidx.compose.material.icons.outlined.PushPin
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.akshay.musicplayer.ui.viewmodel.PlayerViewModel

/** Menu item that keeps a playlist at the top of the Add to playlist sheet. */
@Composable
fun AddSheetPinMenuItem(
    pinKey: String,
    viewModel: PlayerViewModel,
    textPrimary: Color,
    textSecondary: Color,
    onDone: () -> Unit
) {
    val pins by viewModel.addSheetPins.collectAsState()
    val isPinned = pinKey in pins
    DropdownMenuItem(
        text = {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Icon(
                    if (isPinned) Icons.Filled.PushPin else Icons.Outlined.PushPin,
                    contentDescription = null,
                    tint = textSecondary,
                    modifier = Modifier.size(18.dp)
                )
                Text(if (isPinned) "Unpin from Add to playlist" else "Pin to top of Add to playlist", color = textPrimary)
            }
        },
        onClick = {
            onDone()
            viewModel.toggleAddSheetPin(pinKey)
        }
    )
}
