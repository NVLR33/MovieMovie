-- Per-title, per-voter, per-round consent; older yes ballots never imply consent to rewatch.
ALTER TABLE mg_room_choice_ballots ADD COLUMN IF NOT EXISTS rewatch boolean NOT NULL DEFAULT false;
