-- Mini App authentication uses scoped, revocable server tokens, not cookie replacement.
ALTER TABLE mg_telegram_connections ADD COLUMN IF NOT EXISTS daily_quiz boolean NOT NULL DEFAULT false;
ALTER TABLE mg_telegram_connections ADD COLUMN IF NOT EXISTS quiz_timezone text NOT NULL DEFAULT 'Europe/Moscow';
ALTER TABLE mg_telegram_connections ADD COLUMN IF NOT EXISTS quiz_hour integer NOT NULL DEFAULT 9 CHECK (quiz_hour BETWEEN 0 AND 23);
CREATE TABLE IF NOT EXISTS mg_tg_daily_quizzes (
  day text PRIMARY KEY CHECK(day ~ '^\d{4}-\d{2}-\d{2}$'),
  question jsonb NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS mg_tg_daily_attempts (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES mg_users(id) ON DELETE CASCADE,
  day text NOT NULL REFERENCES mg_tg_daily_quizzes(day),
  choice integer NOT NULL CHECK(choice BETWEEN 0 AND 3),
  correct boolean NOT NULL,
  xp integer NOT NULL CHECK(xp IN (0,15)),
  created_at timestamp NOT NULL DEFAULT now(),
  CONSTRAINT mg_tg_daily_once UNIQUE(user_id,day)
);
CREATE TABLE IF NOT EXISTS mg_tg_duels (
  id text PRIMARY KEY,
  host_id integer NOT NULL REFERENCES mg_users(id) ON DELETE CASCADE,
  guest_id integer REFERENCES mg_users(id) ON DELETE CASCADE,
  questions jsonb NOT NULL,
  host_ready boolean NOT NULL DEFAULT false,
  guest_ready boolean NOT NULL DEFAULT false,
  phase text NOT NULL DEFAULT 'waiting' CHECK(phase IN ('waiting','playing','cancelled')),
  starts_at timestamp,
  created_at timestamp NOT NULL DEFAULT now(),
  expires_at timestamp NOT NULL DEFAULT (now()+interval '1 hour'),
  CHECK(guest_id IS NULL OR guest_id<>host_id)
);
CREATE INDEX IF NOT EXISTS mg_tg_duel_host_date ON mg_tg_duels(host_id,created_at);
CREATE TABLE IF NOT EXISTS mg_tg_duel_answers (
  id serial PRIMARY KEY,
  duel_id text NOT NULL REFERENCES mg_tg_duels(id) ON DELETE CASCADE,
  user_id integer NOT NULL REFERENCES mg_users(id) ON DELETE CASCADE,
  round integer NOT NULL CHECK(round BETWEEN 0 AND 4),
  choice integer NOT NULL CHECK(choice BETWEEN 0 AND 3),
  correct boolean NOT NULL,
  elapsed_ms integer NOT NULL CHECK(elapsed_ms BETWEEN 0 AND 20000),
  CONSTRAINT mg_tg_duel_answer_once UNIQUE(duel_id,user_id,round)
);
ALTER TABLE mg_telegram_outbox DROP CONSTRAINT IF EXISTS mg_telegram_outbox_category_check;
ALTER TABLE mg_telegram_outbox ADD CONSTRAINT mg_telegram_outbox_category_check CHECK(category IN ('site','rating','command','daily'));
ALTER TABLE mg_telegram_outbox ADD COLUMN IF NOT EXISTS dedupe_key text;
ALTER TABLE mg_telegram_outbox ADD COLUMN IF NOT EXISTS quiz_day text REFERENCES mg_tg_daily_quizzes(day);
CREATE UNIQUE INDEX IF NOT EXISTS mg_telegram_outbox_dedupe ON mg_telegram_outbox(dedupe_key);
ALTER TABLE mg_tg_daily_quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE mg_tg_daily_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE mg_tg_duels ENABLE ROW LEVEL SECURITY;
ALTER TABLE mg_tg_duel_answers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE mg_tg_daily_quizzes,mg_tg_daily_attempts,mg_tg_duels,mg_tg_duel_answers FROM PUBLIC;
REVOKE ALL ON SEQUENCE mg_tg_daily_attempts_id_seq,mg_tg_duel_answers_id_seq FROM PUBLIC;
DO $$ DECLARE api_role text; BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
      EXECUTE format('REVOKE ALL ON TABLE mg_tg_daily_quizzes,mg_tg_daily_attempts,mg_tg_duels,mg_tg_duel_answers FROM %I',api_role);
      EXECUTE format('REVOKE ALL ON SEQUENCE mg_tg_daily_attempts_id_seq,mg_tg_duel_answers_id_seq FROM %I',api_role);
    END IF;
  END LOOP;
END $$;
