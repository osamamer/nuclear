use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, SystemTime};

use axum::body::{Body, Bytes};
use axum::http::{header, Response, StatusCode};
use futures::StreamExt;
use log::{debug, info, warn};
use reqwest::Client;
use tokio::io::{AsyncReadExt, AsyncSeekExt, AsyncWriteExt, SeekFrom};
use tokio::sync::{watch, Mutex};

const CHUNK_BYTES: u64 = 8 * 1024 * 1024;
const CHUNK_RETRIES: u32 = 3;
const READ_BUFFER_BYTES: usize = 64 * 1024;
pub const FAR_AHEAD_BYTES: u64 = 8 * 1024 * 1024;
const MAX_CACHE_BYTES: u64 = 1024 * 1024 * 1024;
const COMPLETE_SUFFIX: &str = ".complete";

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Progress {
    pub total: Option<u64>,
    pub written: u64,
    pub done: bool,
    pub failure: Option<Failure>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Failure {
    pub status: Option<u16>,
    pub message: String,
}

pub struct Download {
    pub key: String,
    pub path: PathBuf,
    pub mime: String,
    progress: watch::Receiver<Progress>,
}

impl Download {
    pub fn progress(&self) -> Progress {
        self.progress.borrow().clone()
    }

    pub async fn wait_until(&self, predicate: impl Fn(&Progress) -> bool) -> Progress {
        let mut receiver = self.progress.clone();
        loop {
            let current = receiver.borrow_and_update().clone();
            if predicate(&current) || current.done || current.failure.is_some() {
                return current;
            }
            if receiver.changed().await.is_err() {
                return self.progress();
            }
        }
    }
}

pub struct AudioCache {
    dir: PathBuf,
    client: Client,
    active: Mutex<HashMap<String, Arc<Download>>>,
}

fn query_param(url: &reqwest::Url, name: &str) -> Option<String> {
    url.query_pairs()
        .find(|(key, _)| key == name)
        .map(|(_, value)| value.into_owned())
}

pub fn cache_key(url: &str) -> Option<String> {
    let url = reqwest::Url::parse(url).ok()?;
    if !url.host_str()?.ends_with("googlevideo.com") {
        return None;
    }
    let id = query_param(&url, "id")?;
    let itag = query_param(&url, "itag")?;
    let safe = |value: &str| value.chars().all(|character| character.is_ascii_alphanumeric() || "-_.~".contains(character));
    (safe(&id) && safe(&itag)).then(|| format!("{id}-{itag}"))
}

fn mime_of(url: &str) -> String {
    reqwest::Url::parse(url)
        .ok()
        .and_then(|url| query_param(&url, "mime"))
        .unwrap_or_else(|| "application/octet-stream".to_string())
}

fn content_length_of(url: &str) -> Option<u64> {
    reqwest::Url::parse(url)
        .ok()
        .and_then(|url| query_param(&url, "clen"))
        .and_then(|value| value.parse().ok())
}

fn total_from_content_range(value: &str) -> Option<u64> {
    value.rsplit('/').next()?.parse().ok()
}

fn complete_marker(path: &Path) -> PathBuf {
    let mut marker = path.as_os_str().to_owned();
    marker.push(COMPLETE_SUFFIX);
    PathBuf::from(marker)
}

impl AudioCache {
    pub fn new(dir: PathBuf, client: Client) -> Self {
        if let Err(error) = std::fs::create_dir_all(&dir) {
            warn!("[AudioCache] Could not create {}: {error}", dir.display());
        }
        remove_unfinished(&dir);
        Self {
            dir,
            client,
            active: Mutex::new(HashMap::new()),
        }
    }

    pub async fn start(self: &Arc<Self>, url: &str) -> Option<Arc<Download>> {
        let key = cache_key(url)?;
        let path = self.dir.join(&key);
        let mut active = self.active.lock().await;
        if let Some(download) = active.get(&key) {
            if download.progress().failure.is_none() {
                return Some(download.clone());
            }
        }
        if let Some(total) = completed_size(&path) {
            touch(&path);
            let (_, receiver) = watch::channel(Progress {
                total: Some(total),
                written: total,
                done: true,
                failure: None,
            });
            return Some(Arc::new(Download {
                key,
                path,
                mime: mime_of(url),
                progress: receiver,
            }));
        }
        let file = match tokio::fs::File::create(&path).await {
            Ok(file) => file,
            Err(error) => {
                warn!("[AudioCache] Could not create {}: {error}", path.display());
                return None;
            }
        };
        let (sender, receiver) = watch::channel(Progress {
            total: content_length_of(url),
            ..Progress::default()
        });
        let download = Arc::new(Download {
            key: key.clone(),
            path: path.clone(),
            mime: mime_of(url),
            progress: receiver,
        });
        active.insert(key.clone(), download.clone());
        drop(active);

        let cache = self.clone();
        let url = url.to_string();
        tauri::async_runtime::spawn(async move {
            let started = std::time::Instant::now();
            let result = cache.fetch(&url, file, &sender).await;
            match result {
                Ok(total) => {
                    let _ = tokio::fs::write(complete_marker(&path), b"").await;
                    sender.send_modify(|progress| progress.done = true);
                    info!(
                        "[AudioCache] Cached {key} ({} KB) in {:?}",
                        total / 1024,
                        started.elapsed()
                    );
                    cache.evict().await;
                }
                Err(failure) => {
                    warn!("[AudioCache] Download of {key} failed: {}", failure.message);
                    if matches!(failure.status, Some(403 | 410)) {
                        crate::youtube::forget_stream_url(&url).await;
                    }
                    sender.send_modify(|progress| progress.failure = Some(failure));
                    let _ = tokio::fs::remove_file(&path).await;
                }
            }
            cache.active.lock().await.remove(&key);
        });
        Some(download)
    }

    async fn fetch(
        &self,
        url: &str,
        mut file: tokio::fs::File,
        sender: &watch::Sender<Progress>,
    ) -> Result<u64, Failure> {
        let mut total = sender.borrow().total;
        let mut written = 0u64;
        let mut retries = 0;
        while total.is_none_or(|total| written < total) {
            let end = total.map_or(written + CHUNK_BYTES - 1, |total| (written + CHUNK_BYTES).min(total) - 1);
            match self.fetch_chunk(url, written, end, &mut file, sender).await {
                Ok((received, chunk_total)) => {
                    retries = 0;
                    written += received;
                    if total.is_none() {
                        total = chunk_total.or(Some(written));
                        sender.send_modify(|progress| progress.total = total);
                    }
                    if received == 0 {
                        break;
                    }
                }
                Err((failure, received)) => {
                    written += received;
                    retries += 1;
                    if failure.status.is_some() || retries > CHUNK_RETRIES {
                        return Err(failure);
                    }
                    debug!("[AudioCache] Retrying chunk at {written}: {}", failure.message);
                    tokio::time::sleep(Duration::from_millis(300 * u64::from(retries))).await;
                }
            }
        }
        file.flush().await.map_err(|error| Failure {
            status: None,
            message: error.to_string(),
        })?;
        Ok(written)
    }

    async fn fetch_chunk(
        &self,
        url: &str,
        start: u64,
        end: u64,
        file: &mut tokio::fs::File,
        sender: &watch::Sender<Progress>,
    ) -> Result<(u64, Option<u64>), (Failure, u64)> {
        let network = |error: reqwest::Error| Failure {
            status: None,
            message: error.to_string(),
        };
        let response = self
            .client
            .get(url)
            .header(header::RANGE, format!("bytes={start}-{end}"))
            .send()
            .await
            .map_err(|error| (network(error), 0))?;
        let status = response.status();
        if !status.is_success() {
            return Err((
                Failure {
                    status: Some(status.as_u16()),
                    message: format!("YouTube returned {status}"),
                },
                0,
            ));
        }
        let total = response
            .headers()
            .get(header::CONTENT_RANGE)
            .and_then(|value| value.to_str().ok())
            .and_then(total_from_content_range)
            .or_else(|| (status == StatusCode::OK).then(|| response.content_length()).flatten());
        let mut received = 0u64;
        let mut body = response.bytes_stream();
        while let Some(chunk) = body.next().await {
            let chunk = chunk.map_err(|error| (network(error), received))?;
            file.write_all(&chunk).await.map_err(|error| {
                (
                    Failure {
                        status: None,
                        message: error.to_string(),
                    },
                    received,
                )
            })?;
            received += chunk.len() as u64;
            sender.send_modify(|progress| progress.written = start + received);
        }
        Ok((received, total))
    }

    async fn evict(&self) {
        let active: Vec<String> = self.active.lock().await.keys().cloned().collect();
        let dir = self.dir.clone();
        let _ = tokio::task::spawn_blocking(move || evict_oldest(&dir, &active, MAX_CACHE_BYTES)).await;
    }
}

fn completed_size(path: &Path) -> Option<u64> {
    if !complete_marker(path).is_file() {
        return None;
    }
    std::fs::metadata(path).ok().map(|metadata| metadata.len())
}

fn touch(path: &Path) {
    if let Ok(file) = std::fs::File::options().append(true).open(path) {
        let _ = file.set_modified(SystemTime::now());
    }
}

fn remove_unfinished(dir: &Path) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let is_marker = path.to_string_lossy().ends_with(COMPLETE_SUFFIX);
        if !is_marker && !complete_marker(&path).exists() {
            let _ = std::fs::remove_file(&path);
        }
    }
}

fn evict_oldest(dir: &Path, active: &[String], limit: u64) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    let mut files: Vec<(PathBuf, u64, SystemTime)> = entries
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| !path.to_string_lossy().ends_with(COMPLETE_SUFFIX))
        .filter(|path| complete_marker(path).exists())
        .filter(|path| {
            path.file_name()
                .is_some_and(|name| !active.iter().any(|key| key.as_str() == name))
        })
        .filter_map(|path| {
            let metadata = std::fs::metadata(&path).ok()?;
            Some((path, metadata.len(), metadata.modified().ok()?))
        })
        .collect();
    let mut used: u64 = files.iter().map(|(_, size, _)| size).sum();
    files.sort_by_key(|(_, _, modified)| *modified);
    for (path, size, _) in files {
        if used <= limit {
            break;
        }
        let _ = std::fs::remove_file(complete_marker(&path));
        if std::fs::remove_file(&path).is_ok() {
            used -= size;
        }
    }
}

pub fn parse_range(range: &str, total: u64) -> Option<(u64, u64)> {
    let range = range.strip_prefix("bytes=")?;
    if range.contains(',') || total == 0 {
        return None;
    }
    let (start, end) = range.split_once('-')?;
    if start.is_empty() {
        let suffix = end.parse::<u64>().ok()?.min(total);
        return (suffix > 0).then(|| (total - suffix, total - 1));
    }
    let start = start.parse::<u64>().ok()?;
    if start >= total {
        return None;
    }
    let end = if end.is_empty() {
        total - 1
    } else {
        end.parse::<u64>().ok()?.min(total - 1)
    };
    (end >= start).then_some((start, end))
}

pub fn serve(download: Arc<Download>, range: Option<(u64, u64)>, total: u64) -> Response<Body> {
    let (status, start, end) = match range {
        Some((start, end)) => (StatusCode::PARTIAL_CONTENT, start, end),
        None => (StatusCode::OK, 0, total.saturating_sub(1)),
    };
    let length = if total == 0 { 0 } else { end - start + 1 };
    let reader = download.clone();
    let stream = async_stream::stream! {
        let mut file = match tokio::fs::File::open(&reader.path).await {
            Ok(file) => file,
            Err(error) => {
                yield Err(std::io::Error::other(error.to_string()));
                return;
            }
        };
        if let Err(error) = file.seek(SeekFrom::Start(start)).await {
            yield Err(error);
            return;
        }
        let mut position = start;
        let mut buffer = vec![0u8; READ_BUFFER_BYTES];
        while position <= end && length > 0 {
            let progress = reader.wait_until(|progress| progress.written > position).await;
            if progress.written <= position {
                let message = progress
                    .failure
                    .map(|failure| failure.message)
                    .unwrap_or_else(|| "download ended early".to_string());
                yield Err(std::io::Error::other(message));
                return;
            }
            let available = (progress.written.min(end + 1) - position) as usize;
            let wanted = available.min(buffer.len());
            match file.read(&mut buffer[..wanted]).await {
                Ok(0) => tokio::time::sleep(Duration::from_millis(20)).await,
                Ok(read) => {
                    position += read as u64;
                    yield Ok(Bytes::copy_from_slice(&buffer[..read]));
                }
                Err(error) => {
                    yield Err(error);
                    return;
                }
            }
        }
    };
    let mut response = Response::builder()
        .status(status)
        .header(header::ACCEPT_RANGES, "bytes")
        .header(header::CONTENT_LENGTH, length.to_string())
        .header(header::CONTENT_TYPE, download.mime.clone())
        .body(Body::from_stream(stream))
        .unwrap();
    if status == StatusCode::PARTIAL_CONTENT {
        response.headers_mut().insert(
            header::CONTENT_RANGE,
            format!("bytes {start}-{end}/{total}").parse().unwrap(),
        );
    }
    response
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keys_youtube_urls_by_video_and_format() {
        let url = "https://rr4---sn-abc.googlevideo.com/videoplayback?expire=1&id=o-ABC_123&itag=140&mime=audio%2Fmp4&clen=4629389";
        assert_eq!(cache_key(url), Some("o-ABC_123-140".to_string()));
        assert_eq!(mime_of(url), "audio/mp4");
        assert_eq!(content_length_of(url), Some(4_629_389));
    }

    #[test]
    fn does_not_cache_other_hosts_or_unsafe_ids() {
        assert_eq!(cache_key("https://example.com/a.mp3?id=1&itag=2"), None);
        assert_eq!(cache_key("https://x.googlevideo.com/videoplayback?id=../etc&itag=1"), None);
    }

    #[test]
    fn parses_ranges() {
        assert_eq!(parse_range("bytes=0-", 100), Some((0, 99)));
        assert_eq!(parse_range("bytes=10-19", 100), Some((10, 19)));
        assert_eq!(parse_range("bytes=-10", 100), Some((90, 99)));
        assert_eq!(parse_range("bytes=100-", 100), None);
        assert_eq!(total_from_content_range("bytes 0-99/4629389"), Some(4_629_389));
    }

    #[test]
    fn evicts_the_oldest_finished_files_first() {
        let dir = std::env::temp_dir().join(format!("nuclear-audio-cache-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        for (index, name) in ["old", "new", "playing"].iter().enumerate() {
            let path = dir.join(name);
            std::fs::write(&path, vec![0u8; 10]).unwrap();
            std::fs::write(complete_marker(&path), b"").unwrap();
            let file = std::fs::File::options().append(true).open(&path).unwrap();
            file.set_modified(SystemTime::UNIX_EPOCH + Duration::from_secs(index as u64 + 1)).unwrap();
        }
        evict_oldest(&dir, &["playing".to_string()], 15);
        assert!(!dir.join("old").exists());
        assert!(!dir.join("old.complete").exists());
        assert!(dir.join("new").exists());
        assert!(dir.join("playing").exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[tokio::test]
    async fn serves_a_song_that_has_only_just_started_downloading() {
        use axum::{extract::Request, routing::get, Router};

        let song: Vec<u8> = (0..300_000u32).map(|index| (index % 251) as u8).collect();
        let served = song.clone();
        let app = Router::new().route(
            "/videoplayback",
            get(move |request: Request| {
                let song = served.clone();
                async move {
                    tokio::time::sleep(Duration::from_millis(150)).await;
                    let (start, end) = request
                        .headers()
                        .get(header::RANGE)
                        .and_then(|value| value.to_str().ok())
                        .and_then(|value| parse_range(value, song.len() as u64))
                        .unwrap();
                    Response::builder()
                        .status(StatusCode::PARTIAL_CONTENT)
                        .header(
                            header::CONTENT_RANGE,
                            format!("bytes {start}-{end}/{}", song.len()),
                        )
                        .body(Body::from(song[start as usize..=end as usize].to_vec()))
                        .unwrap()
                }
            }),
        );
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });

        let dir = std::env::temp_dir().join(format!("nuclear-audio-serve-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let client = Client::builder()
            .resolve("rr1.googlevideo.com", address)
            .build()
            .unwrap();
        let cache = Arc::new(AudioCache::new(dir.clone(), client));
        let url = format!(
            "http://rr1.googlevideo.com:{}/videoplayback?id=o-TEST&itag=140&mime=audio%2Fmp4&clen={}",
            address.port(),
            song.len()
        );

        let download = cache.start(&url).await.unwrap();
        let response = serve(download, None, song.len() as u64);
        let body = axum::body::to_bytes(response.into_body(), usize::MAX).await.unwrap();

        assert_eq!(body.to_vec(), song);
        let _ = std::fs::remove_dir_all(&dir);
    }

}
