use std::collections::HashMap;
use std::sync::LazyLock;
use std::time::{Duration, Instant};

use log::{debug, warn};
use serde_json::{json, Value};
use tauri::{command, AppHandle, Manager};
use tokio::sync::Mutex;

use crate::youtube_auth::{self, CookieHeader};
use crate::ytdlp::{self, YtdlpSearchResult, YtdlpStreamInfo};

const PLAYER_URL: &str = "https://www.youtube.com/youtubei/v1/player?prettyPrint=false";
const MUSIC_SEARCH_URL: &str = "https://music.youtube.com/youtubei/v1/search?prettyPrint=false";
const VISITOR_URL: &str = "https://www.youtube.com/sw.js_data";
const SONGS_FILTER: &str = "EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D";
const VIDEOS_FILTER: &str = "EgWKAQIQAWoKEAkQChAFEAMQBA%3D%3D";
const WEB_USER_AGENT: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36";
const MUSIC_CLIENT_VERSION: &str = "1.20250506.00.00";
const VISITOR_TTL: Duration = Duration::from_secs(6 * 3600);
const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);
const PREFERRED_AUDIO_ITAGS: [u64; 4] = [140, 251, 250, 139];

struct PlayerClient {
    name: &'static str,
    version: &'static str,
    id: &'static str,
    user_agent: &'static str,
    extra: fn() -> Value,
}

const PLAYER_CLIENTS: [PlayerClient; 2] = [
    PlayerClient {
        name: "VISIONOS",
        version: "1.02",
        id: "101",
        user_agent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
        extra: || {
            json!({
                "deviceMake": "Apple",
                "deviceModel": "RealityDevice17,1",
                "osName": "visionOS",
                "osVersion": "26.5.23O471",
            })
        },
    },
    PlayerClient {
        name: "IOS",
        version: "21.26.4",
        id: "5",
        user_agent: "com.google.ios.youtube/21.26.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
        extra: || {
            json!({
                "deviceMake": "Apple",
                "deviceModel": "iPhone16,2",
                "osName": "iPhone",
                "osVersion": "18.3.2.22D82",
            })
        },
    },
];

static HTTP: LazyLock<reqwest::Client> = LazyLock::new(|| {
    reqwest::Client::builder()
        .timeout(REQUEST_TIMEOUT)
        .connect_timeout(Duration::from_secs(5))
        .pool_idle_timeout(Duration::from_secs(90))
        .build()
        .expect("failed to build the YouTube HTTP client")
});

const LINK_SAFETY_MARGIN_SECS: i64 = 30 * 60;
const LINKS_FILE: &str = "youtube-links.json";

#[derive(serde::Serialize, serde::Deserialize, Clone)]
struct CachedLink {
    info: YtdlpStreamInfo,
    expires_at: i64,
}

static LINKS: LazyLock<Mutex<Option<HashMap<String, CachedLink>>>> = LazyLock::new(|| Mutex::new(None));

fn unix_now() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_secs() as i64)
        .unwrap_or(0)
}

fn link_expiry(stream_url: &str) -> Option<i64> {
    reqwest::Url::parse(stream_url)
        .ok()?
        .query_pairs()
        .find(|(key, _)| key == "expire")?
        .1
        .parse()
        .ok()
}

fn links_path(app_handle: &AppHandle) -> Option<std::path::PathBuf> {
    app_handle.path().app_cache_dir().ok().map(|dir| dir.join(LINKS_FILE))
}

async fn with_links<T>(app_handle: &AppHandle, action: impl FnOnce(&mut HashMap<String, CachedLink>) -> T) -> T {
    let mut links = LINKS.lock().await;
    let map = links.get_or_insert_with(|| {
        links_path(app_handle)
            .and_then(|path| std::fs::read(path).ok())
            .and_then(|bytes| serde_json::from_slice::<HashMap<String, CachedLink>>(&bytes).ok())
            .unwrap_or_default()
    });
    action(map)
}

async fn save_links(app_handle: &AppHandle) {
    let Some(path) = links_path(app_handle) else {
        return;
    };
    let snapshot = {
        let links = LINKS.lock().await;
        links.as_ref().and_then(|map| serde_json::to_vec(map).ok())
    };
    if let Some(bytes) = snapshot {
        if let Some(parent) = path.parent() {
            let _ = tokio::fs::create_dir_all(parent).await;
        }
        let _ = tokio::fs::write(path, bytes).await;
    }
}

async fn cached_link(app_handle: &AppHandle, video_id: &str) -> Option<YtdlpStreamInfo> {
    let now = unix_now();
    with_links(app_handle, |links| {
        links.retain(|_, link| link.expires_at > now);
        links.get(video_id).map(|link| link.info.clone())
    })
    .await
}

async fn remember_link(app_handle: &AppHandle, video_id: &str, info: &YtdlpStreamInfo) {
    let Some(expires_at) = link_expiry(&info.stream_url).map(|expire| expire - LINK_SAFETY_MARGIN_SECS) else {
        return;
    };
    with_links(app_handle, |links| {
        links.insert(
            video_id.to_string(),
            CachedLink {
                info: info.clone(),
                expires_at,
            },
        );
    })
    .await;
    save_links(app_handle).await;
}

pub async fn forget_stream_url(stream_url: &str) {
    if let Some(links) = LINKS.lock().await.as_mut() {
        links.retain(|_, link| link.info.stream_url != stream_url);
    }
}

static VISITOR: LazyLock<Mutex<Option<(String, Instant)>>> = LazyLock::new(|| Mutex::new(None));

async fn visitor_data(refresh: bool) -> Option<String> {
    let mut cached = VISITOR.lock().await;
    if !refresh {
        if let Some((value, fetched_at)) = cached.as_ref() {
            if fetched_at.elapsed() < VISITOR_TTL {
                return Some(value.clone());
            }
        }
    }
    let fetched = fetch_visitor_data().await;
    match &fetched {
        Some(value) => *cached = Some((value.clone(), Instant::now())),
        None => warn!("[youtube] Could not get a visitor id"),
    }
    fetched
}

async fn fetch_visitor_data() -> Option<String> {
    let body = HTTP
        .get(VISITOR_URL)
        .header("User-Agent", WEB_USER_AGENT)
        .send()
        .await
        .ok()?
        .text()
        .await
        .ok()?;
    parse_visitor_data(&body)
}

fn parse_visitor_data(body: &str) -> Option<String> {
    let start = body.find('[')?;
    let data: Value = serde_json::from_str(&body[start..]).ok()?;
    data.pointer("/0/2/0/0/13")?
        .as_str()
        .filter(|value| !value.is_empty())
        .map(str::to_string)
}

fn player_request_body(client: &PlayerClient, video_id: &str, visitor: Option<&str>) -> Value {
    let mut context = (client.extra)();
    context["clientName"] = json!(client.name);
    context["clientVersion"] = json!(client.version);
    context["hl"] = json!("en");
    context["gl"] = json!("US");
    if let Some(visitor) = visitor {
        context["visitorData"] = json!(visitor);
    }
    json!({
        "context": { "client": context },
        "videoId": video_id,
        "contentCheckOk": true,
        "racyCheckOk": true,
    })
}

async fn request_player(
    client: &PlayerClient,
    video_id: &str,
    visitor: Option<&str>,
    account: Option<&CookieHeader>,
) -> Result<Value, String> {
    let mut request = HTTP
        .post(PLAYER_URL)
        .header("Content-Type", "application/json")
        .header("User-Agent", client.user_agent)
        .header("X-YouTube-Client-Name", client.id)
        .header("X-YouTube-Client-Version", client.version)
        .header("Origin", "https://www.youtube.com");
    if let Some(visitor) = visitor {
        request = request.header("X-Goog-Visitor-Id", visitor);
    }
    if let Some(account) = account {
        request = request
            .header("Cookie", &account.cookie)
            .header("X-Origin", "https://www.youtube.com")
            .header(
                "Authorization",
                youtube_auth::authorization_header(&account.sapisid, "https://www.youtube.com"),
            );
    }
    let response = request
        .json(&player_request_body(client, video_id, visitor))
        .send()
        .await
        .map_err(|error| error.to_string())?;
    if !response.status().is_success() {
        return Err(format!("HTTP {}", response.status()));
    }
    response.json::<Value>().await.map_err(|error| error.to_string())
}

#[derive(Debug, PartialEq)]
enum PlayerOutcome {
    Playable(YtdlpStreamInfo),
    Blocked(String),
    Unavailable(String),
}

fn playability_reason(player: &Value) -> String {
    let status = &player["playabilityStatus"];
    status["reason"]
        .as_str()
        .or_else(|| status["status"].as_str())
        .unwrap_or("unknown")
        .to_string()
}

fn is_original_audio(format: &Value) -> bool {
    format["audioTrack"].is_null() || format["audioTrack"]["audioIsDefault"].as_bool() == Some(true)
}

fn codec_of(mime_type: &str) -> Option<String> {
    let start = mime_type.find("codecs=\"")? + "codecs=\"".len();
    let end = mime_type[start..].find('"')? + start;
    Some(mime_type[start..end].to_string())
}

fn container_of(mime_type: &str) -> Option<String> {
    if mime_type.starts_with("audio/mp4") {
        Some("m4a".to_string())
    } else if mime_type.starts_with("audio/webm") {
        Some("webm".to_string())
    } else {
        None
    }
}

fn pick_audio_format(formats: &[Value]) -> Option<&Value> {
    let playable: Vec<&Value> = formats
        .iter()
        .filter(|format| {
            format["mimeType"].as_str().is_some_and(|mime| mime.starts_with("audio/"))
                && format["url"].as_str().is_some_and(|url| url.starts_with("http"))
        })
        .collect();
    let original: Vec<&Value> = if playable.iter().any(|format| is_original_audio(format)) {
        playable.into_iter().filter(|format| is_original_audio(format)).collect()
    } else {
        playable
    };
    PREFERRED_AUDIO_ITAGS
        .iter()
        .find_map(|itag| original.iter().find(|format| format["itag"].as_u64() == Some(*itag)))
        .or_else(|| {
            original
                .iter()
                .max_by_key(|format| format["bitrate"].as_u64().unwrap_or(0))
        })
        .copied()
}

fn parse_player(player: &Value) -> PlayerOutcome {
    let status = player["playabilityStatus"]["status"].as_str().unwrap_or("");
    if status == "LOGIN_REQUIRED" {
        return PlayerOutcome::Blocked(playability_reason(player));
    }
    if status != "OK" {
        return PlayerOutcome::Unavailable(playability_reason(player));
    }
    let formats = player["streamingData"]["adaptiveFormats"]
        .as_array()
        .cloned()
        .unwrap_or_default();
    let Some(format) = pick_audio_format(&formats) else {
        return PlayerOutcome::Unavailable("no playable audio".to_string());
    };
    let mime_type = format["mimeType"].as_str().unwrap_or("");
    let details = &player["videoDetails"];
    let duration_ms = format["approxDurationMs"]
        .as_str()
        .and_then(|value| value.parse::<f64>().ok())
        .or_else(|| {
            details["lengthSeconds"]
                .as_str()
                .and_then(|value| value.parse::<f64>().ok())
                .map(|seconds| seconds * 1000.0)
        });
    PlayerOutcome::Playable(YtdlpStreamInfo {
        stream_url: format["url"].as_str().unwrap_or_default().to_string(),
        duration: duration_ms.map(|ms| ms / 1000.0),
        title: details["title"].as_str().map(str::to_string),
        container: container_of(mime_type),
        codec: codec_of(mime_type),
        abr: format["bitrate"].as_f64().map(|bitrate| bitrate / 1000.0),
        album: None,
        artists: details["author"].as_str().map(|author| vec![author.to_string()]).unwrap_or_default(),
        album_artists: Vec::new(),
        upload_date: None,
    })
}

async fn native_stream(video_id: &str, account: Option<&CookieHeader>) -> Result<YtdlpStreamInfo, String> {
    let mut last_error = String::from("no clients tried");
    let attempts: Vec<(bool, Option<&CookieHeader>)> = match account {
        Some(account) => vec![(false, Some(account)), (false, None), (true, None)],
        None => vec![(false, None), (true, None)],
    };
    for (refresh_visitor, account) in attempts {
        let visitor = visitor_data(refresh_visitor).await;
        let mut blocked = false;
        for client in &PLAYER_CLIENTS {
            match request_player(client, video_id, visitor.as_deref(), account)
                .await
                .map(|player| parse_player(&player))
            {
                Ok(PlayerOutcome::Playable(info)) => {
                    debug!(
                        "[youtube] Resolved {video_id} with {}{}",
                        client.name,
                        if account.is_some() { " (signed in)" } else { "" }
                    );
                    return Ok(info);
                }
                Ok(PlayerOutcome::Blocked(reason)) => {
                    blocked = true;
                    last_error = format!("{}: {reason}", client.name);
                }
                Ok(PlayerOutcome::Unavailable(reason)) => {
                    last_error = format!("{}: {reason}", client.name);
                }
                Err(error) => last_error = format!("{}: {error}", client.name),
            }
        }
        if !blocked && account.is_none() {
            break;
        }
    }
    Err(last_error)
}

fn runs_of(column: &Value) -> Vec<&Value> {
    column["musicResponsiveListItemFlexColumnRenderer"]["text"]["runs"]
        .as_array()
        .map(|runs| runs.iter().collect())
        .unwrap_or_default()
}

fn page_type(run: &Value) -> Option<&str> {
    run.pointer("/navigationEndpoint/browseEndpoint/browseEndpointContextSupportedConfigs/browseEndpointContextMusicConfig/pageType")
        .and_then(Value::as_str)
}

fn parse_duration(text: &str) -> Option<f64> {
    let parts: Vec<&str> = text.trim().split(':').collect();
    if parts.len() < 2 || parts.len() > 3 {
        return None;
    }
    parts.iter().try_fold(0.0, |total, part| {
        part.parse::<u32>().ok().map(|value| total * 60.0 + f64::from(value))
    })
}

fn parse_count(text: &str) -> Option<f64> {
    let number = text.split_whitespace().next()?;
    let (digits, multiplier) = match number.chars().last()? {
        'K' => (&number[..number.len() - 1], 1e3),
        'M' => (&number[..number.len() - 1], 1e6),
        'B' => (&number[..number.len() - 1], 1e9),
        _ => (number, 1.0),
    };
    digits.replace(',', "").parse::<f64>().ok().map(|value| value * multiplier)
}

fn video_id_of(item: &Value) -> Option<String> {
    item.pointer("/playlistItemData/videoId")
        .or_else(|| {
            item.pointer("/overlay/musicItemThumbnailOverlayRenderer/content/musicPlayButtonRenderer/playNavigationEndpoint/watchEndpoint/videoId")
        })
        .and_then(Value::as_str)
        .map(str::to_string)
}

fn parse_search_item(item: &Value, is_song: bool) -> Option<YtdlpSearchResult> {
    let columns = item["flexColumns"].as_array()?;
    let title = runs_of(columns.first()?).first()?["text"].as_str()?.to_string();
    let id = video_id_of(item)?;
    let details: Vec<&Value> = columns.iter().skip(1).flat_map(runs_of).collect();
    let artists: Vec<String> = details
        .iter()
        .filter(|run| {
            matches!(
                page_type(run),
                Some("MUSIC_PAGE_TYPE_ARTIST") | Some("MUSIC_PAGE_TYPE_USER_CHANNEL")
            )
        })
        .filter_map(|run| run["text"].as_str().map(str::to_string))
        .collect();
    let texts: Vec<&str> = details.iter().filter_map(|run| run["text"].as_str()).collect();
    let duration = texts.iter().rev().find_map(|text| parse_duration(text));
    let view_count = texts
        .iter()
        .find(|text| text.ends_with(" plays") || text.ends_with(" views"))
        .and_then(|text| parse_count(text));
    let artist = if artists.is_empty() {
        texts.first().map(|text| text.to_string())
    } else {
        Some(artists.join(", "))
    };
    let channel = match (is_song, artist) {
        (true, Some(artist)) => Some(format!("{} - Topic", artists.first().cloned().unwrap_or(artist))),
        (_, artist) => artist,
    };
    let thumbnail = item
        .pointer("/thumbnail/musicThumbnailRenderer/thumbnail/thumbnails")
        .and_then(Value::as_array)
        .and_then(|thumbnails| thumbnails.last())
        .and_then(|thumbnail| thumbnail["url"].as_str())
        .map(str::to_string)
        .or_else(|| Some(format!("https://i.ytimg.com/vi/{id}/hqdefault.jpg")));
    Some(YtdlpSearchResult {
        id,
        title,
        duration,
        thumbnail,
        channel,
        view_count,
    })
}

fn collect_items<'a>(value: &'a Value, found: &mut Vec<&'a Value>) {
    match value {
        Value::Object(map) => {
            for (key, child) in map {
                if key == "musicResponsiveListItemRenderer" {
                    found.push(child);
                } else {
                    collect_items(child, found);
                }
            }
        }
        Value::Array(items) => items.iter().for_each(|child| collect_items(child, found)),
        _ => {}
    }
}

fn parse_search(response: &Value, is_song: bool) -> Vec<YtdlpSearchResult> {
    let mut items = Vec::new();
    collect_items(response, &mut items);
    items
        .into_iter()
        .filter_map(|item| parse_search_item(item, is_song))
        .collect()
}

async fn music_search(query: &str, filter: &str) -> Result<Value, String> {
    let response = HTTP
        .post(MUSIC_SEARCH_URL)
        .header("Content-Type", "application/json")
        .header("User-Agent", WEB_USER_AGENT)
        .header("Origin", "https://music.youtube.com")
        .header("Referer", "https://music.youtube.com/")
        .json(&json!({
            "context": { "client": {
                "clientName": "WEB_REMIX",
                "clientVersion": MUSIC_CLIENT_VERSION,
                "hl": "en",
                "gl": "US",
            }},
            "query": query,
            "params": filter,
        }))
        .send()
        .await
        .map_err(|error| error.to_string())?;
    if !response.status().is_success() {
        return Err(format!("HTTP {}", response.status()));
    }
    response.json::<Value>().await.map_err(|error| error.to_string())
}

fn merge_results(songs: Vec<YtdlpSearchResult>, videos: Vec<YtdlpSearchResult>, limit: usize) -> Vec<YtdlpSearchResult> {
    let mut seen = std::collections::HashSet::new();
    let song_limit = limit.div_ceil(2).max(1);
    let (first_songs, rest_songs) = songs.split_at(songs.len().min(song_limit));
    first_songs
        .iter()
        .chain(videos.iter())
        .chain(rest_songs.iter())
        .filter(|result| seen.insert(result.id.clone()))
        .take(limit)
        .map(|result| YtdlpSearchResult {
            id: result.id.clone(),
            title: result.title.clone(),
            duration: result.duration,
            thumbnail: result.thumbnail.clone(),
            channel: result.channel.clone(),
            view_count: result.view_count,
        })
        .collect()
}

async fn native_search(query: &str, limit: usize) -> Result<Vec<YtdlpSearchResult>, String> {
    let (songs, videos) = tokio::join!(music_search(query, SONGS_FILTER), music_search(query, VIDEOS_FILTER));
    if let (Err(songs_error), Err(_)) = (&songs, &videos) {
        return Err(songs_error.clone());
    }
    let songs = songs.map(|response| parse_search(&response, true)).unwrap_or_default();
    let videos = videos.map(|response| parse_search(&response, false)).unwrap_or_default();
    Ok(merge_results(songs, videos, limit))
}

#[command]
#[specta::specta]
pub async fn youtube_search(
    app_handle: AppHandle,
    query: String,
    max_results: Option<u32>,
) -> Result<Vec<YtdlpSearchResult>, String> {
    let limit = max_results.unwrap_or(10) as usize;
    let started = Instant::now();
    match native_search(&query, limit).await {
        Ok(results) if !results.is_empty() => {
            debug!("[youtube] Search '{query}' took {:?}", started.elapsed());
            Ok(results)
        }
        outcome => {
            warn!("[youtube] Native search failed ({:?}), using yt-dlp", outcome.err());
            ytdlp::ytdlp_search(app_handle, query, max_results).await
        }
    }
}

#[command]
#[specta::specta]
pub async fn youtube_get_stream(app_handle: AppHandle, video_id: String) -> Result<YtdlpStreamInfo, String> {
    if let Some(info) = cached_link(&app_handle, &video_id).await {
        debug!("[youtube] Reusing the link for {video_id}");
        return Ok(info);
    }
    let info = resolve_stream(&app_handle, &video_id).await?;
    remember_link(&app_handle, &video_id, &info).await;
    Ok(info)
}

async fn resolve_stream(app_handle: &AppHandle, video_id: &str) -> Result<YtdlpStreamInfo, String> {
    let app_handle = app_handle.clone();
    let video_id = video_id.to_string();
    let started = Instant::now();
    let account = youtube_auth::signed_in_cookie_header(&app_handle);
    let error = match native_stream(&video_id, account.as_ref()).await {
        Ok(info) => {
            debug!("[youtube] Stream for {video_id} took {:?}", started.elapsed());
            return Ok(info);
        }
        Err(error) => error,
    };
    warn!("[youtube] Native stream failed for {video_id} ({error}), using yt-dlp");
    let url = format!("https://www.youtube.com/watch?v={video_id}");
    if let Some(cookies_file) = youtube_auth::signed_in_cookies_file(&app_handle) {
        match ytdlp::get_stream(&app_handle, &url, Some(&cookies_file)).await {
            Ok(info) => return Ok(info),
            Err(error) => warn!("[youtube] Signed-in yt-dlp failed for {video_id}: {error}"),
        }
    }
    ytdlp::get_stream(&app_handle, &url, None).await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn format(itag: u64, mime: &str, default_track: Option<bool>) -> Value {
        let mut value = json!({
            "itag": itag,
            "mimeType": mime,
            "url": format!("https://example.com/{itag}"),
            "bitrate": itag * 1000,
            "approxDurationMs": "213089",
        });
        if let Some(is_default) = default_track {
            value["audioTrack"] = json!({ "audioIsDefault": is_default });
        }
        value
    }

    #[test]
    fn parses_visitor_data() {
        let body = r#")]}'
[["yt.sw.adr",null,[[[null,null,null,null,null,null,null,null,null,null,null,null,null,"CgtzMDhuV0Ny"]]]]]"#;
        assert_eq!(parse_visitor_data(body), Some("CgtzMDhuV0Ny".to_string()));
    }

    #[test]
    fn prefers_m4a_audio() {
        let formats = vec![
            format(251, "audio/webm; codecs=\"opus\"", None),
            format(140, "audio/mp4; codecs=\"mp4a.40.2\"", None),
        ];
        assert_eq!(pick_audio_format(&formats).unwrap()["itag"], 140);
    }

    #[test]
    fn picks_the_original_audio_track() {
        let formats = vec![
            format(140, "audio/mp4; codecs=\"mp4a.40.2\"", Some(false)),
            format(251, "audio/webm; codecs=\"opus\"", Some(true)),
        ];
        assert_eq!(pick_audio_format(&formats).unwrap()["itag"], 251);
    }

    #[test]
    fn skips_formats_without_direct_urls() {
        let mut ciphered = format(140, "audio/mp4; codecs=\"mp4a.40.2\"", None);
        ciphered.as_object_mut().unwrap().remove("url");
        let formats = vec![ciphered, format(251, "audio/webm; codecs=\"opus\"", None)];
        assert_eq!(pick_audio_format(&formats).unwrap()["itag"], 251);
    }

    #[test]
    fn reads_a_playable_player_response() {
        let player = json!({
            "playabilityStatus": { "status": "OK" },
            "videoDetails": { "title": "Never Gonna Give You Up", "author": "Rick Astley", "lengthSeconds": "213" },
            "streamingData": { "adaptiveFormats": [format(140, "audio/mp4; codecs=\"mp4a.40.2\"", None)] },
        });
        let PlayerOutcome::Playable(info) = parse_player(&player) else {
            panic!("expected a playable stream");
        };
        assert_eq!(info.stream_url, "https://example.com/140");
        assert_eq!(info.container.as_deref(), Some("m4a"));
        assert_eq!(info.codec.as_deref(), Some("mp4a.40.2"));
        assert_eq!(info.duration, Some(213.089));
        assert_eq!(info.artists, vec!["Rick Astley".to_string()]);
    }

    #[test]
    fn reports_bot_checks_as_blocked() {
        let player = json!({ "playabilityStatus": { "status": "LOGIN_REQUIRED", "reason": "Sign in to confirm you're not a bot" } });
        assert_eq!(
            parse_player(&player),
            PlayerOutcome::Blocked("Sign in to confirm you're not a bot".to_string())
        );
    }

    #[test]
    fn parses_durations_and_counts() {
        assert_eq!(parse_duration("5:48"), Some(348.0));
        assert_eq!(parse_duration("1:02:03"), Some(3723.0));
        assert_eq!(parse_duration("326K plays"), None);
        assert_eq!(parse_count("326K plays"), Some(326_000.0));
        assert_eq!(parse_count("1.2M views"), Some(1_200_000.0));
    }

    fn run(text: &str, page: Option<&str>) -> Value {
        match page {
            Some(page) => json!({ "text": text, "navigationEndpoint": { "browseEndpoint": {
                "browseEndpointContextSupportedConfigs": { "browseEndpointContextMusicConfig": { "pageType": page } }
            }}}),
            None => json!({ "text": text }),
        }
    }

    fn column(runs: Vec<Value>) -> Value {
        json!({ "musicResponsiveListItemFlexColumnRenderer": { "text": { "runs": runs } } })
    }

    #[test]
    fn parses_a_song_search_result() {
        let response = json!({ "contents": [{ "musicResponsiveListItemRenderer": {
            "flexColumns": [
                column(vec![run("Etlob Enaya", None)]),
                column(vec![
                    run("Leila Mourad", Some("MUSIC_PAGE_TYPE_ARTIST")),
                    run(" • ", None),
                    run("The Best Of Leila Mourad", Some("MUSIC_PAGE_TYPE_ALBUM")),
                    run(" • ", None),
                    run("5:48", None),
                ]),
                column(vec![run("326K plays", None)]),
            ],
            "playlistItemData": { "videoId": "rQ-XqgXdwF0" },
        }}]});
        assert_eq!(
            parse_search(&response, true),
            vec![YtdlpSearchResult {
                id: "rQ-XqgXdwF0".to_string(),
                title: "Etlob Enaya".to_string(),
                duration: Some(348.0),
                thumbnail: Some("https://i.ytimg.com/vi/rQ-XqgXdwF0/hqdefault.jpg".to_string()),
                channel: Some("Leila Mourad - Topic".to_string()),
                view_count: Some(326_000.0),
            }]
        );
    }

    #[tokio::test]
    #[ignore = "talks to YouTube"]
    async fn live_search_and_stream() {
        for query in ["Leila Mourad Otlob Enaya", "Shakira Loca", "Julia Boutros Ya Ossas"] {
            let started = Instant::now();
            let results = native_search(query, 10).await.expect("search");
            println!("search '{query}': {} results in {:?}", results.len(), started.elapsed());
            for result in results.iter().take(3) {
                println!("  {} | {} | {:?} | {:?}", result.id, result.title, result.channel, result.duration);
            }
            let first = &results[0];
            let started = Instant::now();
            let info = native_stream(&first.id, None).await.expect("stream");
            println!("  stream {:?} {:?} in {:?}", info.container, info.abr, started.elapsed());
        }
    }

    #[tokio::test]
    #[ignore = "talks to YouTube"]
    async fn live_download_through_cache() {
        let dir = std::env::temp_dir().join(format!("nuclear-live-cache-{}", std::process::id()));
        let cache = std::sync::Arc::new(crate::audio_cache::AudioCache::new(dir.clone(), reqwest::Client::new()));
        for video_id in ["rQ-XqgXdwF0", "oXy-wkhQYtI"] {
            let started = Instant::now();
            let info = native_stream(video_id, None).await.expect("stream");
            let resolved = started.elapsed();
            let download = cache.start(&info.stream_url).await.expect("cacheable");
            let first = download.wait_until(|progress| progress.written >= 256 * 1024).await;
            let first_audio = started.elapsed();
            let done = download.wait_until(|progress| progress.done).await;
            println!(
                "{video_id}: link {resolved:?}, first 256KB {first_audio:?}, whole {} KB in {:?}, failure {:?}",
                done.written / 1024,
                started.elapsed(),
                first.failure
            );
            assert!(done.done);
            assert_eq!(Some(done.written), done.total);
            assert_eq!(std::fs::metadata(&download.path).unwrap().len(), done.written);
        }
        std::fs::remove_dir_all(dir).unwrap();
    }
}
