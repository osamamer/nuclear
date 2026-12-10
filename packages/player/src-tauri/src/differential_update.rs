use std::collections::HashMap;
use std::path::PathBuf;

use base64::Engine;
use futures::StreamExt;
use log::{info, warn};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use specta::Type;
use tauri::{AppHandle, Emitter, Manager, Runtime};
use tauri_plugin_updater::{Update, UpdaterExt};

const MIN_CHUNK: usize = 16 * 1024;
const MAX_CHUNK: usize = 256 * 1024;
const BOUNDARY_MASK: u32 = 0xffff_0000;
const MAX_DIFFERENTIAL_SHARE: f64 = 0.7;
const MAX_RANGES: usize = 400;
const RANGE_CONCURRENCY: usize = 4;
const INSTALLED_PACKAGE: &str = "installed.deb";
pub const PROGRESS_EVENT: &str = "updater:progress";

#[derive(Deserialize)]
pub struct Blockmap {
    pub size: usize,
    pub sha256: String,
    pub chunks: Vec<(usize, String)>,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Piece {
    Reuse { from: usize, length: usize },
    Fetch { from: usize, length: usize },
}

#[derive(Clone, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgress {
    pub downloaded_bytes: f64,
    pub total_bytes: Option<f64>,
    pub is_differential: bool,
}

#[derive(Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct UpdateOutcome {
    pub installed: bool,
    pub version: Option<String>,
    pub downloaded_bytes: f64,
    pub package_bytes: f64,
}

fn gear_table() -> [u32; 256] {
    let mut table = [0u32; 256];
    let mut state: u32 = 2_463_534_242;
    for entry in table.iter_mut() {
        state ^= state << 13;
        state ^= state >> 17;
        state ^= state << 5;
        *entry = state;
    }
    table
}

pub fn chunk_lengths(data: &[u8]) -> Vec<usize> {
    let table = gear_table();
    let mut lengths = Vec::new();
    let mut start = 0;
    let mut hash: u32 = 0;
    for (offset, byte) in data.iter().enumerate() {
        hash = (hash << 1).wrapping_add(table[*byte as usize]);
        let length = offset + 1 - start;
        if (length >= MIN_CHUNK && hash & BOUNDARY_MASK == 0) || length >= MAX_CHUNK {
            lengths.push(length);
            start = offset + 1;
            hash = 0;
        }
    }
    if start < data.len() {
        lengths.push(data.len() - start);
    }
    lengths
}

fn chunk_hash(data: &[u8]) -> String {
    let digest = Sha256::digest(data);
    digest[..16].iter().map(|byte| format!("{byte:02x}")).collect()
}

pub fn plan(old: &[u8], new_map: &Blockmap) -> Vec<Piece> {
    let mut known = HashMap::new();
    let mut offset = 0;
    for length in chunk_lengths(old) {
        known
            .entry(chunk_hash(&old[offset..offset + length]))
            .or_insert(offset);
        offset += length;
    }

    let mut pieces: Vec<Piece> = Vec::new();
    let mut new_offset = 0;
    for (length, hash) in &new_map.chunks {
        let piece = match known.get(hash) {
            Some(&from) => Piece::Reuse {
                from,
                length: *length,
            },
            None => Piece::Fetch {
                from: new_offset,
                length: *length,
            },
        };
        new_offset += length;
        match (pieces.last_mut(), &piece) {
            (
                Some(Piece::Fetch { from, length }),
                Piece::Fetch {
                    from: next_from,
                    length: next_length,
                },
            ) if *from + *length == *next_from => *length += next_length,
            (
                Some(Piece::Reuse { from, length }),
                Piece::Reuse {
                    from: next_from,
                    length: next_length,
                },
            ) if *from + *length == *next_from => *length += next_length,
            _ => pieces.push(piece),
        }
    }
    pieces
}

pub fn fetched_bytes(pieces: &[Piece]) -> usize {
    pieces
        .iter()
        .map(|piece| match piece {
            Piece::Fetch { length, .. } => *length,
            Piece::Reuse { .. } => 0,
        })
        .sum()
}

fn sha256_hex(data: &[u8]) -> String {
    Sha256::digest(data)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn verify_signature<R: Runtime>(app: &AppHandle<R>, data: &[u8], signature: &str) -> Result<(), String> {
    let pubkey = app
        .config()
        .plugins
        .0
        .get("updater")
        .and_then(|updater| updater.get("pubkey"))
        .and_then(|key| key.as_str())
        .ok_or("The updater public key is missing")?;
    let decode = |value: &str| -> Result<String, String> {
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(value)
            .map_err(|error| error.to_string())?;
        String::from_utf8(bytes).map_err(|error| error.to_string())
    };
    let public_key =
        minisign_verify::PublicKey::decode(&decode(pubkey)?).map_err(|error| error.to_string())?;
    let signature = minisign_verify::Signature::decode(&decode(signature)?)
        .map_err(|error| error.to_string())?;
    public_key
        .verify(data, &signature, true)
        .map_err(|error| error.to_string())
}

fn installed_package_path<R: Runtime>(app: &AppHandle<R>) -> Option<PathBuf> {
    app.path()
        .app_cache_dir()
        .ok()
        .map(|dir| dir.join("updates").join(INSTALLED_PACKAGE))
}

fn emit_progress<R: Runtime>(app: &AppHandle<R>, downloaded: u64, total: Option<u64>, is_differential: bool) {
    let _ = app.emit(
        PROGRESS_EVENT,
        UpdateProgress {
            downloaded_bytes: downloaded as f64,
            total_bytes: total.map(|value| value as f64),
            is_differential,
        },
    );
}

async fn fetch_range(
    client: &reqwest::Client,
    url: &str,
    from: usize,
    length: usize,
) -> Result<Vec<u8>, String> {
    let response = client
        .get(url)
        .header(
            reqwest::header::RANGE,
            format!("bytes={}-{}", from, from + length - 1),
        )
        .send()
        .await
        .map_err(|error| error.to_string())?;
    if response.status() != reqwest::StatusCode::PARTIAL_CONTENT {
        return Err(format!("Range request returned {}", response.status()));
    }
    let bytes = response.bytes().await.map_err(|error| error.to_string())?;
    if bytes.len() != length {
        return Err(format!("Expected {length} bytes, got {}", bytes.len()));
    }
    Ok(bytes.to_vec())
}

async fn download_differential<R: Runtime>(
    app: &AppHandle<R>,
    update: &Update,
) -> Result<(Vec<u8>, u64), String> {
    let old_path = installed_package_path(app).ok_or("No cache directory")?;
    let old = tokio::fs::read(&old_path)
        .await
        .map_err(|_| "No installed package to update from".to_string())?;
    let url = update.download_url.to_string();
    let client = reqwest::Client::new();
    let blockmap: Blockmap = client
        .get(format!("{url}.blockmap"))
        .send()
        .await
        .and_then(|response| response.error_for_status())
        .map_err(|error| error.to_string())?
        .json()
        .await
        .map_err(|error| error.to_string())?;

    let pieces = plan(&old, &blockmap);
    let to_fetch = fetched_bytes(&pieces);
    let fetch_count = pieces
        .iter()
        .filter(|piece| matches!(piece, Piece::Fetch { .. }))
        .count();
    if to_fetch as f64 > blockmap.size as f64 * MAX_DIFFERENTIAL_SHARE || fetch_count > MAX_RANGES
    {
        return Err(format!(
            "Too much changed for a differential update ({to_fetch} of {} bytes)",
            blockmap.size
        ));
    }
    info!(
        "Differential update: fetching {to_fetch} of {} bytes in {fetch_count} ranges",
        blockmap.size
    );

    let total = Some(to_fetch as u64);
    let mut downloaded: u64 = 0;
    emit_progress(app, 0, total, true);
    let ranges: Vec<(usize, usize)> = pieces
        .iter()
        .filter_map(|piece| match piece {
            Piece::Fetch { from, length } => Some((*from, *length)),
            Piece::Reuse { .. } => None,
        })
        .collect();
    let mut fetched = HashMap::new();
    let mut stream = futures::stream::iter(ranges.into_iter().map(|(from, length)| {
        let client = &client;
        let url = &url;
        async move { (from, fetch_range(client, url, from, length).await) }
    }))
    .buffer_unordered(RANGE_CONCURRENCY);
    while let Some((from, result)) = stream.next().await {
        let bytes = result?;
        downloaded += bytes.len() as u64;
        fetched.insert(from, bytes);
        emit_progress(app, downloaded, total, true);
    }

    let mut assembled = Vec::with_capacity(blockmap.size);
    for piece in &pieces {
        match piece {
            Piece::Reuse { from, length } => {
                assembled.extend_from_slice(&old[*from..*from + *length]);
            }
            Piece::Fetch { from, .. } => {
                assembled.extend_from_slice(fetched.get(from).ok_or("Missing range")?);
            }
        }
    }
    if assembled.len() != blockmap.size || sha256_hex(&assembled) != blockmap.sha256 {
        return Err("The assembled package does not match the release".into());
    }
    verify_signature(app, &assembled, &update.signature)?;
    Ok((assembled, downloaded))
}

async fn download_full<R: Runtime>(app: &AppHandle<R>, update: &Update) -> Result<(Vec<u8>, u64), String> {
    let mut downloaded: u64 = 0;
    let bytes = update
        .download(
            |chunk, total| {
                downloaded += chunk as u64;
                emit_progress(app, downloaded, total, false);
            },
            || {},
        )
        .await
        .map_err(|error| error.to_string())?;
    let size = bytes.len() as u64;
    Ok((bytes, size))
}

async fn remember_installed_package<R: Runtime>(app: &AppHandle<R>, bytes: &[u8]) {
    let Some(path) = installed_package_path(app) else {
        return;
    };
    let Some(dir) = path.parent() else {
        return;
    };
    let temporary = dir.join(format!("{INSTALLED_PACKAGE}.partial"));
    let saved = async {
        tokio::fs::create_dir_all(dir).await?;
        tokio::fs::write(&temporary, bytes).await?;
        tokio::fs::rename(&temporary, &path).await
    }
    .await;
    if let Err(error) = saved {
        warn!("Could not keep the installed package for the next update: {error}");
    }
}

fn is_debian_package(update: &Update) -> bool {
    update.download_url.path().ends_with(".deb")
}

#[tauri::command]
#[specta::specta]
pub async fn install_update(app: AppHandle) -> Result<UpdateOutcome, String> {
    let updater = app.updater().map_err(|error| error.to_string())?;
    let Some(update) = updater.check().await.map_err(|error| error.to_string())? else {
        return Ok(UpdateOutcome {
            installed: false,
            version: None,
            downloaded_bytes: 0.0,
            package_bytes: 0.0,
        });
    };

    let differential = if is_debian_package(&update) {
        match download_differential(&app, &update).await {
            Ok(result) => Some(result),
            Err(reason) => {
                info!("Downloading the full update instead: {reason}");
                None
            }
        }
    } else {
        None
    };
    let (bytes, downloaded) = match differential {
        Some(result) => result,
        None => download_full(&app, &update).await?,
    };

    update.install(&bytes).map_err(|error| error.to_string())?;
    if is_debian_package(&update) {
        remember_installed_package(&app, &bytes).await;
    }
    Ok(UpdateOutcome {
        installed: true,
        version: Some(update.version.clone()),
        downloaded_bytes: downloaded as f64,
        package_bytes: bytes.len() as f64,
    })
}

#[cfg(test)]
#[path = "differential_update.test.rs"]
mod tests;
