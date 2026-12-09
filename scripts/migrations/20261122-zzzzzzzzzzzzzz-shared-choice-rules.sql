-- Unrestricted default preserves existing rooms. Rules become immutable when a round starts.
ALTER TABLE mg_watch_rooms ADD COLUMN IF NOT EXISTS choice_rules jsonb NOT NULL DEFAULT '{"format":"all","maxMinutes":0,"wantedGenres":[],"excludedGenres":[]}'::jsonb;
