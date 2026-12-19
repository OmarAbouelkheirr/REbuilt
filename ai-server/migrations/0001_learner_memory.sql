CREATE TABLE IF NOT EXISTS learner_memory (
    player_id TEXT PRIMARY KEY,
    understood_concepts TEXT NOT NULL DEFAULT '[]',
    recurring_mistakes TEXT NOT NULL DEFAULT '[]',
    chapters TEXT NOT NULL DEFAULT '[]',
    notes TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
);
