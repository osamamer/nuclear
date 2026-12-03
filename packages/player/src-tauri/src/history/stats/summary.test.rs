use super::{ListeningSummary, TrackListeningStats};
use crate::history::fixtures;
use crate::history::fixtures::{local_date, seed_play, TrackSnapshotBuilder};
use crate::history::HistoryDb;

#[tokio::test]
async fn summarizes_only_the_requested_range_and_counts_first_time_artists() {
    let db = HistoryDb(fixtures::pool().await);
    let believer = TrackSnapshotBuilder::new("Believer")
        .artists(&["John Maus"])
        .build();
    let duet = TrackSnapshotBuilder::new("Fright Night")
        .artists(&["John Maus", "Ariel Pink"])
        .build();
    seed_play(&db, "play-1", &believer, local_date(1), 30_000).await;
    seed_play(&db, "play-2", &believer, local_date(10), 60_000).await;
    seed_play(&db, "play-3", &duet, local_date(11), 90_000).await;
    seed_play(&db, "play-4", &duet, local_date(25), 90_000).await;

    let summary = db
        .listening_summary(local_date(5), local_date(20))
        .await
        .unwrap();

    assert_eq!(
        summary,
        ListeningSummary {
            ms_played: 150_000,
            plays: 2,
            tracks: 2,
            artists: 2,
            new_artists: 1,
        }
    );
}

#[tokio::test]
async fn summarizes_an_empty_range_as_zeroes() {
    let db = HistoryDb(fixtures::pool().await);

    let summary = db.listening_summary(0, i64::MAX).await.unwrap();

    assert_eq!(
        summary,
        ListeningSummary {
            ms_played: 0,
            plays: 0,
            tracks: 0,
            artists: 0,
            new_artists: 0,
        }
    );
}

#[tokio::test]
async fn track_stats_match_the_song_regardless_of_casing() {
    let db = HistoryDb(fixtures::pool().await);
    let believer = TrackSnapshotBuilder::new("Believer")
        .artists(&["John Maus"])
        .build();
    let other = TrackSnapshotBuilder::new("Cop Killer")
        .artists(&["John Maus"])
        .build();
    seed_play(&db, "play-1", &believer, local_date(1), 30_000).await;
    seed_play(&db, "play-2", &believer, local_date(10), 60_000).await;
    seed_play(&db, "play-3", &other, local_date(11), 90_000).await;

    let stats = db
        .track_stats(&["JOHN MAUS".to_string()], "believer")
        .await
        .unwrap();

    assert_eq!(
        stats,
        TrackListeningStats {
            ms_played: 90_000,
            plays: 2,
            first_played_at: Some(local_date(1)),
            last_played_at: Some(local_date(10)),
        }
    );
}
