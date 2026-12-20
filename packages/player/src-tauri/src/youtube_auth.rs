use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use log::{error, info, warn};
use sha1::{Digest, Sha1};
use tauri::webview::{Cookie, PageLoadEvent};
use tauri::{command, AppHandle, Emitter, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const WINDOW_LABEL: &str = "youtube-sign-in";
const COOKIES_FILE: &str = "youtube-cookies.txt";
const AUTH_CHANGED_EVENT: &str = "youtube-auth-changed";
const SIGN_IN_URL: &str =
    "https://accounts.google.com/ServiceLogin?service=youtube&continue=https%3A%2F%2Fmusic.youtube.com%2F";
const COOKIE_URLS: [&str; 3] = [
    "https://www.youtube.com",
    "https://music.youtube.com",
    "https://accounts.google.com",
];
const AUTH_COOKIES: [&str; 3] = ["SAPISID", "__Secure-3PAPISID", "__Secure-1PAPISID"];

static CAPTURING: AtomicBool = AtomicBool::new(false);

pub fn cookies_path(app_handle: &AppHandle) -> Option<PathBuf> {
    app_handle
        .path()
        .app_data_dir()
        .ok()
        .map(|dir| dir.join(COOKIES_FILE))
}

pub fn signed_in_cookies_file(app_handle: &AppHandle) -> Option<String> {
    cookies_path(app_handle)
        .filter(|path| path.is_file())
        .map(|path| path.to_string_lossy().into_owned())
}

pub struct CookieHeader {
    pub cookie: String,
    pub sapisid: String,
}

pub fn parse_cookie_file(contents: &str) -> Option<CookieHeader> {
    let pairs: Vec<(String, String)> = contents
        .lines()
        .filter_map(|line| {
            let line = line.strip_prefix("#HttpOnly_").unwrap_or(line);
            if line.starts_with('#') {
                return None;
            }
            let fields: Vec<&str> = line.split('\t').collect();
            if fields.len() != 7 || !fields[0].ends_with("youtube.com") {
                return None;
            }
            Some((fields[5].to_string(), fields[6].to_string()))
        })
        .collect();
    let sapisid = AUTH_COOKIES
        .iter()
        .find_map(|name| pairs.iter().find(|(key, _)| key == name).map(|(_, value)| value.clone()))?;
    let cookie = pairs
        .iter()
        .map(|(key, value)| format!("{key}={value}"))
        .collect::<Vec<_>>()
        .join("; ");
    Some(CookieHeader { cookie, sapisid })
}

pub fn signed_in_cookie_header(app_handle: &AppHandle) -> Option<CookieHeader> {
    let path = cookies_path(app_handle)?;
    parse_cookie_file(&std::fs::read_to_string(path).ok()?)
}

pub fn sapisid_hash(sapisid: &str, origin: &str, timestamp: u64) -> String {
    let digest = Sha1::digest(format!("{timestamp} {sapisid} {origin}").as_bytes());
    let hex: String = digest.iter().map(|byte| format!("{byte:02x}")).collect();
    format!("SAPISIDHASH {timestamp}_{hex}")
}

pub fn authorization_header(sapisid: &str, origin: &str) -> String {
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or(0);
    sapisid_hash(sapisid, origin, timestamp)
}

fn netscape_line(cookie: &Cookie<'static>) -> Option<String> {
    let domain = cookie.domain()?.to_string();
    let include_subdomains = if domain.starts_with('.') { "TRUE" } else { "FALSE" };
    let expires = cookie
        .expires_datetime()
        .map(|datetime| datetime.unix_timestamp().max(0))
        .unwrap_or(0);
    let line = format!(
        "{domain}\t{include_subdomains}\t{}\t{}\t{expires}\t{}\t{}",
        cookie.path().unwrap_or("/"),
        if cookie.secure().unwrap_or(false) { "TRUE" } else { "FALSE" },
        cookie.name(),
        cookie.value(),
    );
    Some(if cookie.http_only().unwrap_or(false) {
        format!("#HttpOnly_{line}")
    } else {
        line
    })
}

fn collect_cookies(window: &WebviewWindow) -> Vec<Cookie<'static>> {
    let mut seen = std::collections::HashSet::new();
    COOKIE_URLS
        .iter()
        .filter_map(|url| Url::parse(url).ok())
        .flat_map(|url| window.cookies_for_url(url).unwrap_or_default())
        .filter(|cookie| {
            seen.insert((
                cookie.domain().unwrap_or_default().to_string(),
                cookie.name().to_string(),
            ))
        })
        .collect()
}

fn has_auth_cookie(cookies: &[Cookie<'static>]) -> bool {
    cookies.iter().any(|cookie| {
        AUTH_COOKIES.contains(&cookie.name())
            && cookie.domain().is_some_and(|domain| domain.ends_with("youtube.com"))
    })
}

fn save_cookies(app_handle: &AppHandle, cookies: &[Cookie<'static>]) -> Result<(), String> {
    let path = cookies_path(app_handle).ok_or("No app data directory")?;
    let mut contents = String::from("# Netscape HTTP Cookie File\n");
    for line in cookies.iter().filter_map(netscape_line) {
        contents.push_str(&line);
        contents.push('\n');
    }
    std::fs::write(&path, contents).map_err(|error| error.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
    }
    Ok(())
}

fn capture_when_signed_in(window: WebviewWindow) {
    if CAPTURING.swap(true, Ordering::SeqCst) {
        return;
    }
    tauri::async_runtime::spawn(async move {
        let app_handle = window.app_handle().clone();
        let cookies = {
            let window = window.clone();
            tauri::async_runtime::spawn_blocking(move || collect_cookies(&window))
                .await
                .unwrap_or_default()
        };
        if has_auth_cookie(&cookies) {
            match save_cookies(&app_handle, &cookies) {
                Ok(()) => {
                    info!("[youtube] Signed in, saved {} cookies", cookies.len());
                    let _ = app_handle.emit(AUTH_CHANGED_EVENT, true);
                    let _ = window.close();
                }
                Err(message) => error!("[youtube] Could not save sign-in cookies: {message}"),
            }
        }
        CAPTURING.store(false, Ordering::SeqCst);
    });
}

fn is_youtube_page(url: &Url) -> bool {
    url.host_str()
        .is_some_and(|host| host == "youtube.com" || host.ends_with(".youtube.com"))
}

#[command]
#[specta::specta]
pub async fn youtube_sign_in(app_handle: AppHandle) -> Result<(), String> {
    if let Some(window) = app_handle.get_webview_window(WINDOW_LABEL) {
        let _ = window.set_focus();
        return Ok(());
    }
    let url = Url::parse(SIGN_IN_URL).map_err(|error| error.to_string())?;
    WebviewWindowBuilder::new(&app_handle, WINDOW_LABEL, WebviewUrl::External(url))
        .title("Sign in to YouTube")
        .inner_size(480.0, 720.0)
        .incognito(true)
        .on_page_load(|window, payload| {
            if payload.event() == PageLoadEvent::Finished && is_youtube_page(payload.url()) {
                capture_when_signed_in(window);
            }
        })
        .build()
        .map_err(|error| {
            warn!("[youtube] Could not open the sign-in window: {error}");
            error.to_string()
        })?;
    Ok(())
}

#[command]
#[specta::specta]
pub fn youtube_sign_out(app_handle: AppHandle) -> Result<(), String> {
    if let Some(path) = cookies_path(&app_handle).filter(|path| path.exists()) {
        std::fs::remove_file(path).map_err(|error| error.to_string())?;
    }
    let _ = app_handle.emit(AUTH_CHANGED_EVENT, false);
    Ok(())
}

#[command]
#[specta::specta]
pub fn youtube_is_signed_in(app_handle: AppHandle) -> bool {
    signed_in_cookie_header(&app_handle).is_some()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_youtube_cookies_from_a_netscape_file() {
        let file = "# Netscape HTTP Cookie File\n\
            .youtube.com\tTRUE\t/\tTRUE\t1800000000\tSAPISID\tabc/def\n\
            #HttpOnly_.youtube.com\tTRUE\t/\tTRUE\t1800000000\tSID\tsecret\n\
            .google.com\tTRUE\t/\tTRUE\t1800000000\tNID\tother\n";
        let header = parse_cookie_file(file).unwrap();
        assert_eq!(header.sapisid, "abc/def");
        assert_eq!(header.cookie, "SAPISID=abc/def; SID=secret");
    }

    #[test]
    fn needs_an_auth_cookie() {
        let file = ".youtube.com\tTRUE\t/\tTRUE\t0\tPREF\tf1=1\n";
        assert!(parse_cookie_file(file).is_none());
    }

    #[test]
    fn hashes_like_youtube_expects() {
        assert_eq!(
            sapisid_hash("abc", "https://www.youtube.com", 1700000000),
            format!(
                "SAPISIDHASH 1700000000_{}",
                Sha1::digest(b"1700000000 abc https://www.youtube.com")
                    .iter()
                    .map(|byte| format!("{byte:02x}"))
                    .collect::<String>()
            )
        );
    }
}
