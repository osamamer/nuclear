use serde::Serialize;
use specta_typescript::Number;

use crate::history::fingerprint::fingerprint;
use crate::history::HistoryDb;

#[derive(Debug, PartialEq, Serialize, specta::Type, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct ListeningSummary {
    #[specta(type = Number<i64>)]
    pub ms_played: i64,
    #[specta(type = Number<i64>)]
    pub plays: i64,
    #[specta(type = Number<i64>)]
    pub tracks: i64,
    #[specta(type = Number<i64>)]
    pub artists: i64,
    #[specta(type = Number<i64>)]
    pub new_artists: i64,
}

#[derive(Debug, PartialEq, Serialize, specta::Type, sqlx::FromRow)]
#[serde(rename_all = "camelCase")]
pub struct TrackListeningStats {
    #[specta(type = Number<i64>)]
    pub ms_played: i64,
    #[specta(type = Number<i64>)]
    pub plays: i64,
    #[specta(type = Option<Number<i64>>)]
    pub first_played_at: Option<i64>,
    #[specta(type = Option<Number<i64>>)]
    pub last_played_at: Option<i64>,
}

impl HistoryDb {
    pub async fn listening_summary(&self, from: i64, to: i64) -> Result<ListeningSummary, String> {
        sqlx::query_as::<_, ListeningSummary>(
            "\
            WITH plays AS ( \
                SELECT track_id, started_at, ms_played \
                FROM play_listening_time \
                WHERE started_at <= ?2 \
            ), \
            artist_plays AS ( \
                SELECT artist.value AS name, \
                    MIN(plays.started_at) AS first_at, \
                    MAX(plays.started_at) AS last_at \
                FROM plays \
                JOIN tracks ON tracks.id = plays.track_id \
                JOIN json_each(tracks.artists) AS artist \
                GROUP BY artist.value \
            ) \
            SELECT COALESCE(SUM(ms_played), 0) AS ms_played, \
                COUNT(*) AS plays, \
                COUNT(DISTINCT track_id) AS tracks, \
                (SELECT COUNT(*) FROM artist_plays WHERE last_at >= ?1) AS artists, \
                (SELECT COUNT(*) FROM artist_plays WHERE first_at >= ?1) AS new_artists \
            FROM plays \
            WHERE started_at >= ?1",
        )
        .bind(from)
        .bind(to)
        .fetch_one(self.pool())
        .await
        .map_err(|err| format!("Failed to summarize listening: {err}"))
    }

    pub async fn track_stats(
        &self,
        artists: &[String],
        title: &str,
    ) -> Result<TrackListeningStats, String> {
        sqlx::query_as::<_, TrackListeningStats>(
            "\
            SELECT COALESCE(SUM(play_listening_time.ms_played), 0) AS ms_played, \
                COUNT(*) AS plays, \
                MIN(play_listening_time.started_at) AS first_played_at, \
                MAX(play_listening_time.started_at) AS last_played_at \
            FROM play_listening_time \
            JOIN tracks ON tracks.id = play_listening_time.track_id \
            WHERE tracks.fingerprint = ?",
        )
        .bind(fingerprint(artists, title))
        .fetch_one(self.pool())
        .await
        .map_err(|err| format!("Failed to fetch track stats: {err}"))
    }
}

#[cfg(test)]
#[path = "summary.test.rs"]
mod tests;
