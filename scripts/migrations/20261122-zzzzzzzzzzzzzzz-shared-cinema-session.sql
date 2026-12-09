-- Approved room programme and authoritative playback anchor. No direct browser access.
ALTER TABLE mg_watch_rooms ADD COLUMN IF NOT EXISTS cinema_session jsonb;
