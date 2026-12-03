CREATE TABLE sync_plays (
    play_id TEXT PRIMARY KEY,
    ms_played INTEGER NOT NULL,
    end_reason TEXT
);

CREATE TABLE sync_deleted_plays (
    play_id TEXT PRIMARY KEY
);
