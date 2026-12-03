use super::*;
use crate::history::fixtures;
use crate::history::types::{PlayEvent, PlayEventKind};

async fn db() -> HistoryDb {
    HistoryDb(fixtures::pool().await)
}

fn remote(id: &str, ms_played: i64) -> RemotePlay {
    RemotePlay {
        id: id.into(),
        title: "Creep".into(),
        artists: vec!["Radiohead".into()],
        album_title: None,
        duration_ms: Some(240_000),
        artwork_url: None,
        provider: None,
        provider_id: None,
        started_at: 1000,
        ms_played,
        end_reason: Some(PlayEndReason::Finished),
        end_position_ms: None,
    }
}

async fn record(db: &HistoryDb, play_id: &str, kind: PlayEventKind, at: i64) {
    let is_started = kind == PlayEventKind::Started;
    db.record_event(PlayEvent {
        play_id: play_id.into(),
        kind,
        at,
        position_ms: at,
        seek_to_ms: None,
        snapshot: is_started.then(|| fixtures::TrackSnapshotBuilder::new("Local").build()),
    })
    .await
    .unwrap();
}

fn synced(play: &HistoryEntry) -> SyncedPlay {
    SyncedPlay {
        play_id: play.play_id.clone(),
        ms_played: play.ms_played,
        end_reason: play.end_reason,
    }
}

#[tokio::test]
async fn local_plays_are_pending_until_synced_and_again_when_they_grow() {
    let db = db().await;
    record(&db, "local", PlayEventKind::Started, 0).await;
    assert!(db.pending_plays(10).await.unwrap().plays.is_empty());

    record(&db, "local", PlayEventKind::Paused, 1000).await;
    let pending = db.pending_plays(10).await.unwrap().plays;
    assert_eq!(pending[0].ms_played, 1000);
    db.mark_plays_synced(vec![synced(&pending[0])], vec![])
        .await
        .unwrap();
    assert!(db.pending_plays(10).await.unwrap().plays.is_empty());

    record(&db, "local", PlayEventKind::Resumed, 2000).await;
    record(&db, "local", PlayEventKind::Finished, 5000).await;
    let pending = db.pending_plays(10).await.unwrap().plays;
    assert_eq!(pending[0].ms_played, 4000);
    assert_eq!(pending[0].end_reason, Some(PlayEndReason::Finished));
}

#[tokio::test]
async fn remote_plays_appear_in_history_once_and_are_not_sent_back() {
    let db = db().await;
    db.apply_remote_plays(vec![remote("phone", 3000)], vec![])
        .await
        .unwrap();
    db.apply_remote_plays(vec![remote("phone", 5000)], vec![])
        .await
        .unwrap();

    let entries = db.entries(10, 0).await.unwrap();
    assert_eq!(entries.len(), 1);
    assert_eq!(entries[0].ms_played, 5000);
    assert_eq!(entries[0].end_reason, Some(PlayEndReason::Finished));
    assert!(db.pending_plays(10).await.unwrap().plays.is_empty());
}

#[tokio::test]
async fn deleting_a_synced_play_is_reported_but_a_remote_deletion_is_not() {
    let db = db().await;
    db.apply_remote_plays(vec![remote("one", 3000), remote("two", 3000)], vec![])
        .await
        .unwrap();
    db.apply_remote_plays(vec![], vec!["one".into()])
        .await
        .unwrap();
    db.delete_range(0, 10_000).await.unwrap();

    let deleted = db.pending_plays(10).await.unwrap().deleted_play_ids;
    assert_eq!(deleted, vec!["two".to_string()]);
    db.mark_plays_synced(vec![], deleted).await.unwrap();
    assert!(db
        .pending_plays(10)
        .await
        .unwrap()
        .deleted_play_ids
        .is_empty());
}

#[tokio::test]
async fn reset_makes_every_play_pending_again() {
    let db = db().await;
    db.apply_remote_plays(vec![remote("phone", 3000)], vec![])
        .await
        .unwrap();
    db.reset_sync().await.unwrap();
    assert_eq!(db.pending_plays(10).await.unwrap().plays.len(), 1);
}

#[tokio::test]
async fn a_local_play_keeps_its_details_when_the_server_sends_it_back() {
    let db = db().await;
    record(&db, "local", PlayEventKind::Started, 0).await;
    record(&db, "local", PlayEventKind::Paused, 1000).await;
    record(&db, "local", PlayEventKind::Resumed, 2000).await;
    record(&db, "local", PlayEventKind::Finished, 4000).await;
    let pending = db.pending_plays(10).await.unwrap().plays;
    db.mark_plays_synced(vec![synced(&pending[0])], vec![])
        .await
        .unwrap();

    db.apply_remote_plays(vec![remote("local", pending[0].ms_played)], vec![])
        .await
        .unwrap();

    let events: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM play_events")
        .fetch_one(db.pool())
        .await
        .unwrap();
    assert_eq!(events, 4);
}
