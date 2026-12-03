use sqlx::SqliteConnection;

use crate::history::types::{
    HistoryEntry, HistoryEntryRow, PendingPlays, PlayEndReason, RemotePlay, SyncedPlay,
    TrackSnapshot,
};
use crate::history::writes::upsert_track;
use crate::history::HistoryDb;

const UNKNOWN_PROVIDER: &str = "unknown";

async fn remove_play(conn: &mut SqliteConnection, play_id: &str) -> Result<(), String> {
    for statement in [
        "DELETE FROM play_events WHERE play_id = ?",
        "DELETE FROM sync_plays WHERE play_id = ?",
        "DELETE FROM sync_deleted_plays WHERE play_id = ?",
    ] {
        sqlx::query(statement)
            .bind(play_id)
            .execute(&mut *conn)
            .await
            .map_err(|err| format!("Failed to remove play: {err}"))?;
    }
    Ok(())
}

async fn insert_event(
    conn: &mut SqliteConnection,
    play: &RemotePlay,
    kind: &str,
    track_id: Option<i64>,
    at: i64,
    position_ms: i64,
) -> Result<(), String> {
    let is_started = track_id.is_some();
    sqlx::query(
        "INSERT INTO play_events (play_id, track_id, kind, at, position_ms, provider, provider_id) \
         VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&play.id)
    .bind(track_id)
    .bind(kind)
    .bind(at)
    .bind(position_ms)
    .bind(is_started.then(|| play.provider.as_deref().unwrap_or(UNKNOWN_PROVIDER)))
    .bind(is_started.then(|| play.provider_id.as_deref().unwrap_or_default()))
    .execute(conn)
    .await
    .map(|_| ())
    .map_err(|err| format!("Failed to insert synced play: {err}"))
}

async fn insert_play(conn: &mut SqliteConnection, play: &RemotePlay) -> Result<(), String> {
    let snapshot = TrackSnapshot {
        title: play.title.clone(),
        artists: play.artists.clone(),
        album_title: play.album_title.clone(),
        duration_ms: play.duration_ms,
        artwork_url: play.artwork_url.clone(),
        provider: String::new(),
        provider_id: String::new(),
    };
    let track_id = upsert_track(conn, &snapshot, play.started_at).await?;
    let end_kind = match play.end_reason {
        Some(PlayEndReason::Finished) => "finished",
        Some(PlayEndReason::Skipped) => "skipped",
        Some(PlayEndReason::Stopped) => "stopped",
        None => "paused",
    };

    insert_event(conn, play, "started", Some(track_id), play.started_at, 0).await?;
    insert_event(
        conn,
        play,
        end_kind,
        None,
        play.started_at + play.ms_played,
        play.end_position_ms.unwrap_or(play.ms_played),
    )
    .await
}

async fn is_already_synced(conn: &mut SqliteConnection, play: &RemotePlay) -> Result<bool, String> {
    sqlx::query_scalar(
        "SELECT EXISTS ( \
         SELECT 1 FROM sync_plays s \
         JOIN play_events e ON e.play_id = s.play_id \
         WHERE s.play_id = ? AND s.ms_played = ? AND s.end_reason IS ?)",
    )
    .bind(&play.id)
    .bind(play.ms_played)
    .bind(play.end_reason)
    .fetch_one(conn)
    .await
    .map_err(|err| format!("Failed to look up synced play: {err}"))
}

async fn mark_synced(conn: &mut SqliteConnection, play: &SyncedPlay) -> Result<(), String> {
    sqlx::query(
        "INSERT OR REPLACE INTO sync_plays (play_id, ms_played, end_reason) VALUES (?, ?, ?)",
    )
    .bind(&play.play_id)
    .bind(play.ms_played)
    .bind(play.end_reason)
    .execute(conn)
    .await
    .map(|_| ())
    .map_err(|err| format!("Failed to mark play as synced: {err}"))
}

impl HistoryDb {
    pub async fn pending_plays(&self, limit: i64) -> Result<PendingPlays, String> {
        let plays: Vec<HistoryEntry> = sqlx::query_as::<_, HistoryEntryRow>(
            "SELECT e.play_id, e.provider, e.provider_id, \
             t.title, t.artists, t.album_title, t.duration_ms, t.artwork_url, \
             e.at AS started_at, p.ms_played, p.end_reason, p.end_position_ms \
             FROM play_listening_time p \
             JOIN play_events e ON e.play_id = p.play_id AND e.kind = 'started' \
             JOIN tracks t ON t.id = e.track_id \
             LEFT JOIN sync_plays s ON s.play_id = p.play_id \
             WHERE s.play_id IS NULL \
             OR s.ms_played <> p.ms_played \
             OR s.end_reason IS NOT p.end_reason \
             ORDER BY e.at LIMIT ?",
        )
        .bind(limit)
        .fetch_all(self.pool())
        .await
        .map_err(|err| format!("Failed to fetch unsynced plays: {err}"))?
        .into_iter()
        .map(HistoryEntryRow::into_entry)
        .collect::<Result<_, _>>()?;

        let deleted_play_ids = sqlx::query_scalar("SELECT play_id FROM sync_deleted_plays LIMIT ?")
            .bind(limit)
            .fetch_all(self.pool())
            .await
            .map_err(|err| format!("Failed to fetch deleted plays: {err}"))?;

        Ok(PendingPlays {
            plays,
            deleted_play_ids,
        })
    }

    pub async fn mark_plays_synced(
        &self,
        plays: Vec<SyncedPlay>,
        deleted_play_ids: Vec<String>,
    ) -> Result<(), String> {
        let mut tx = self.begin().await?;
        for play in &plays {
            mark_synced(&mut tx, play).await?;
        }
        for play_id in &deleted_play_ids {
            sqlx::query("DELETE FROM sync_deleted_plays WHERE play_id = ?")
                .bind(play_id)
                .execute(&mut *tx)
                .await
                .map_err(|err| format!("Failed to clear deleted play: {err}"))?;
        }
        tx.commit()
            .await
            .map_err(|err| format!("Failed to commit synced plays: {err}"))
    }

    pub async fn apply_remote_plays(
        &self,
        plays: Vec<RemotePlay>,
        deleted_play_ids: Vec<String>,
    ) -> Result<(), String> {
        let mut tx = self.begin().await?;
        for play in &plays {
            if is_already_synced(&mut tx, play).await? {
                continue;
            }
            remove_play(&mut tx, &play.id).await?;
            insert_play(&mut tx, play).await?;
            let synced = SyncedPlay {
                play_id: play.id.clone(),
                ms_played: play.ms_played,
                end_reason: play.end_reason,
            };
            mark_synced(&mut tx, &synced).await?;
        }
        for play_id in &deleted_play_ids {
            remove_play(&mut tx, play_id).await?;
        }
        if !deleted_play_ids.is_empty() {
            sqlx::query(
                "DELETE FROM tracks WHERE NOT EXISTS ( \
                 SELECT 1 FROM play_events WHERE track_id = tracks.id)",
            )
            .execute(&mut *tx)
            .await
            .map_err(|err| format!("Failed to delete orphaned tracks: {err}"))?;
        }
        tx.commit()
            .await
            .map_err(|err| format!("Failed to commit remote plays: {err}"))
    }

    pub async fn reset_sync(&self) -> Result<(), String> {
        for statement in ["DELETE FROM sync_plays", "DELETE FROM sync_deleted_plays"] {
            sqlx::query(statement)
                .execute(self.pool())
                .await
                .map_err(|err| format!("Failed to reset history sync: {err}"))?;
        }
        Ok(())
    }
}

#[cfg(test)]
#[path = "sync.test.rs"]
mod tests;
