-- Shared selection extends existing rooms; it does not add synchronized playback.
ALTER TABLE mg_watch_rooms ALTER COLUMN movie_id DROP NOT NULL;
ALTER TABLE mg_watch_rooms ADD COLUMN IF NOT EXISTS choice_phase text;
ALTER TABLE mg_watch_rooms ADD COLUMN IF NOT EXISTS choice_version integer NOT NULL DEFAULT 1;
ALTER TABLE mg_watch_rooms ADD COLUMN IF NOT EXISTS choice_round integer NOT NULL DEFAULT 0;
ALTER TABLE mg_watch_rooms ADD COLUMN IF NOT EXISTS choice_movie_ids integer[] NOT NULL DEFAULT '{}';
ALTER TABLE mg_watch_rooms ADD COLUMN IF NOT EXISTS choice_expires_at timestamp;
CREATE INDEX IF NOT EXISTS mg_watch_room_choice_host ON mg_watch_rooms(host_id,choice_expires_at);
CREATE TABLE IF NOT EXISTS mg_room_choice_members (
  id serial PRIMARY KEY,
  room_id text NOT NULL REFERENCES mg_watch_rooms(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES mg_users(id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS mg_room_choice_member ON mg_room_choice_members(room_id,user_id);
CREATE INDEX IF NOT EXISTS mg_room_choice_member_user ON mg_room_choice_members(user_id,room_id);
CREATE TABLE IF NOT EXISTS mg_room_choice_ballots (
  id serial PRIMARY KEY,
  room_id text NOT NULL REFERENCES mg_watch_rooms(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES mg_users(id) ON DELETE CASCADE,
  movie_id integer NOT NULL,
  accept boolean NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS mg_room_choice_ballot ON mg_room_choice_ballots(room_id,user_id,movie_id);
-- No direct browser/PostgREST access to membership or private ballots.
ALTER TABLE mg_watch_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE mg_room_choice_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE mg_room_choice_ballots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mg_watch_rooms,mg_room_choice_members,mg_room_choice_ballots FROM PUBLIC;
REVOKE ALL ON SEQUENCE mg_room_choice_members_id_seq,mg_room_choice_ballots_id_seq FROM PUBLIC;
DO $$ DECLARE role_name text; BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=role_name) THEN
      EXECUTE format('REVOKE ALL ON mg_watch_rooms,mg_room_choice_members,mg_room_choice_ballots FROM %I',role_name);
      EXECUTE format('REVOKE ALL ON SEQUENCE mg_room_choice_members_id_seq,mg_room_choice_ballots_id_seq FROM %I',role_name);
    END IF;
  END LOOP;
END $$;
