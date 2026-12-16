use std::fs;
use std::path::{Path, PathBuf};

use tauri::{image::Image, AppHandle, Manager, State};

use crate::light_profile::CurrentProfile;

const ICON_NAME: &str = "nuclear-music-player";
const ICON_SIZE_DIR: &str = "512x512";

fn user_icon_path(data_home: &Path) -> PathBuf {
    data_home
        .join("icons")
        .join("hicolor")
        .join(ICON_SIZE_DIR)
        .join("apps")
        .join(format!("{ICON_NAME}.png"))
}

fn data_home() -> Option<PathBuf> {
    std::env::var_os("XDG_DATA_HOME")
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".local/share")))
}

pub fn write_icon_if_changed(path: &Path, png: &[u8]) -> Result<bool, String> {
    if fs::read(path).ok().as_deref() == Some(png) {
        return Ok(false);
    }
    let parent = path.parent().ok_or("icon path has no parent")?;
    fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    let temporary = parent.join(format!(".{ICON_NAME}.png.tmp"));
    fs::write(&temporary, png).map_err(|error| error.to_string())?;
    fs::rename(&temporary, path).map_err(|error| error.to_string())?;
    Ok(true)
}

fn install_user_icon(png: &[u8]) -> Result<(), String> {
    let Some(data_home) = data_home() else {
        return Ok(());
    };
    if write_icon_if_changed(&user_icon_path(&data_home), png)? {
        let theme_dir = data_home.join("icons").join("hicolor");
        let _ = fs::File::open(&theme_dir)
            .and_then(|dir| dir.set_modified(std::time::SystemTime::now()));
        log::info!("Updated desktop icon to match accent color");
    }
    Ok(())
}

#[cfg(windows)]
mod taskbar {
    use std::collections::HashMap;
    use std::sync::{LazyLock, Mutex};

    use tauri::{image::Image, WebviewWindow};
    use windows::Win32::Foundation::{LPARAM, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateIcon, DestroyIcon, SendMessageW, HICON, ICON_BIG, WM_SETICON,
    };

    static BIG_ICONS: LazyLock<Mutex<HashMap<isize, isize>>> =
        LazyLock::new(|| Mutex::new(HashMap::new()));

    fn build_icon(image: &Image<'_>) -> Result<HICON, String> {
        let mut bgra = image.rgba().to_vec();
        let and_mask = vec![0u8; image.width().div_ceil(16) as usize * 2 * image.height() as usize];
        for pixel in bgra.chunks_exact_mut(4) {
            pixel.swap(0, 2);
        }
        unsafe {
            CreateIcon(
                None,
                image.width() as i32,
                image.height() as i32,
                1,
                32,
                and_mask.as_ptr(),
                bgra.as_ptr(),
            )
        }
        .map_err(|error| error.to_string())
    }

    pub fn set_taskbar_icon(window: &WebviewWindow, image: &Image<'_>) -> Result<(), String> {
        let hwnd = window.hwnd().map_err(|error| error.to_string())?;
        let icon = build_icon(image)?;
        unsafe {
            SendMessageW(
                hwnd,
                WM_SETICON,
                Some(WPARAM(ICON_BIG as usize)),
                Some(LPARAM(icon.0 as isize)),
            );
        }
        let mut icons = BIG_ICONS.lock().map_err(|error| error.to_string())?;
        if let Some(previous) = icons.insert(hwnd.0 as isize, icon.0 as isize) {
            unsafe {
                let _ = DestroyIcon(HICON(previous as *mut _));
            }
        }
        Ok(())
    }
}

#[tauri::command]
#[specta::specta]
pub fn set_app_icon(
    app: AppHandle,
    profile: State<'_, CurrentProfile>,
    png: Vec<u8>,
) -> Result<(), String> {
    let image = Image::from_bytes(&png).map_err(|error| error.to_string())?;
    for window in app.webview_windows().values() {
        if let Err(error) = window.set_icon(image.clone()) {
            log::warn!("Failed to set window icon: {error}");
        }
        #[cfg(windows)]
        if let Err(error) = taskbar::set_taskbar_icon(window, &image) {
            log::warn!("Failed to set taskbar icon: {error}");
        }
    }

    let is_flatpak = std::env::var("FLATPAK_ID").is_ok();
    if cfg!(target_os = "linux") && profile.name.is_none() && !is_flatpak {
        install_user_icon(&png)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_icon_into_hicolor_theme_and_skips_identical_content() {
        let directory = tempfile::tempdir().unwrap();
        let path = user_icon_path(directory.path());

        assert!(write_icon_if_changed(&path, b"first").unwrap());
        assert!(!write_icon_if_changed(&path, b"first").unwrap());
        assert!(write_icon_if_changed(&path, b"second").unwrap());

        assert_eq!(fs::read(&path).unwrap(), b"second");
        assert!(path.ends_with("icons/hicolor/512x512/apps/nuclear-music-player.png"));
    }
}
