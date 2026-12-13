-- Explicit, revocable group consent; no chat history or member names stored.
CREATE TABLE IF NOT EXISTS mg_tg_group_chats (
  chat_id text PRIMARY KEY CHECK(chat_id ~ '^-[1-9][0-9]{0,15}$'),
  enabled boolean NOT NULL DEFAULT true,
  last_sent_at timestamp,
  last_pick_at timestamp
);
CREATE TABLE IF NOT EXISTS mg_tg_group_members (
  id serial PRIMARY KEY,
  chat_id text NOT NULL REFERENCES mg_tg_group_chats(chat_id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES mg_users(id) ON DELETE CASCADE,
  telegram_id text NOT NULL CHECK(telegram_id ~ '^[1-9][0-9]{0,15}$'),
  joined_at timestamp NOT NULL DEFAULT now(),
  CONSTRAINT mg_tg_group_user UNIQUE(chat_id,user_id),
  CONSTRAINT mg_tg_group_telegram UNIQUE(chat_id,telegram_id)
);
ALTER TABLE mg_tg_duels ADD COLUMN IF NOT EXISTS rematch_of text REFERENCES mg_tg_duels(id);
CREATE UNIQUE INDEX IF NOT EXISTS mg_tg_duel_rematch ON mg_tg_duels(rematch_of);
-- Only explicit administrator-approved frames, never auto-imported catalogue posters.
CREATE TABLE IF NOT EXISTS mg_tg_quiz_media (
  id serial PRIMARY KEY,
  movie_id integer NOT NULL REFERENCES mg_movies(id) ON DELETE CASCADE,
  url text NOT NULL,
  alt_text text NOT NULL,
  rights_note text NOT NULL,
  theme text NOT NULL DEFAULT 'Кино по кадрам',
  enabled boolean NOT NULL DEFAULT true,
  approved_by integer REFERENCES mg_users(id) ON DELETE SET NULL,
  approved_at timestamp NOT NULL DEFAULT now()
);
ALTER TABLE mg_tg_group_chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE mg_tg_group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE mg_tg_quiz_media ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE mg_tg_group_chats,mg_tg_group_members,mg_tg_quiz_media FROM PUBLIC;
REVOKE ALL ON SEQUENCE mg_tg_group_members_id_seq,mg_tg_quiz_media_id_seq FROM PUBLIC;
DO $$ DECLARE r text; BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r) THEN
      EXECUTE format('REVOKE ALL ON TABLE mg_tg_group_chats,mg_tg_group_members,mg_tg_quiz_media FROM %I',r);
      EXECUTE format('REVOKE ALL ON SEQUENCE mg_tg_group_members_id_seq,mg_tg_quiz_media_id_seq FROM %I',r);
    END IF;
  END LOOP;
END $$;
