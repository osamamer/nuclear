pub mod commands;
pub mod fingerprint;
pub mod reads;
pub mod stats;
pub mod sync;
pub mod types;
pub mod writes;

use sqlx::sqlite::SqlitePool;
use tauri::Manager;

pub struct HistoryDb(pub SqlitePool);

impl HistoryDb {
    pub(crate) fn pool(&self) -> &SqlitePool {
        &self.0
    }
}

async fn open_history_db(app_handle: &tauri::AppHandle) -> Result<SqlitePool, String> {
    let data_dir = app_handle
        .path()
        .app_data_dir()
        .map_err(|err| format!("Failed to resolve app data dir: {err}"))?;

    let pool = crate::db::open(&data_dir.join("databases").join("history.db")).await?;

    sqlx::migrate!("./migrations/history")
        .run(&pool)
        .await
        .map_err(|err| format!("Failed to run history migrations: {err}"))?;

    Ok(pool)
}

pub fn init_history(app_handle: tauri::AppHandle) {
    match tauri::async_runtime::block_on(open_history_db(&app_handle)) {
        Ok(pool) => {
            app_handle.manage(HistoryDb(pool));
            log::info!("History database initialized");
        }
        Err(err) => log::error!("{err}"),
    }
}

#[cfg(test)]
pub mod fixtures;
