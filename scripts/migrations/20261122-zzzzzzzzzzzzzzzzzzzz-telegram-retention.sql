-- Optional retention is off until each person explicitly opts in.
CREATE TABLE IF NOT EXISTS mg_tg_retention_preferences (
  user_id integer PRIMARY KEY REFERENCES mg_users(id) ON DELETE CASCADE,
  streak boolean NOT NULL DEFAULT false,
  anniversary boolean NOT NULL DEFAULT false,
  social boolean NOT NULL DEFAULT false,
  share_reviews boolean NOT NULL DEFAULT false,
  social_since timestamp NOT NULL DEFAULT now(),
  share_reviews_since timestamp NOT NULL DEFAULT now(),
  last_checked_at timestamp
);
-- Do not invent dates for historical ratings. Track a continuous 10/10 period from now on.
CREATE TABLE IF NOT EXISTS mg_rating_moments (
  rating_id integer PRIMARY KEY REFERENCES mg_ratings(id) ON DELETE CASCADE,
  perfect_at timestamp
);
CREATE INDEX IF NOT EXISTS mg_rating_moments_date ON mg_rating_moments(perfect_at);
CREATE OR REPLACE FUNCTION mg_track_perfect_rating() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_catalog AS $$
DECLARE moment timestamp;
BEGIN
  IF NEW.value = 10 THEN
    IF TG_OP = 'INSERT' OR OLD.value IS DISTINCT FROM 10 THEN
      moment := timezone('UTC',now());
    ELSE
      SELECT perfect_at INTO moment FROM mg_rating_moments WHERE rating_id=NEW.id;
    END IF;
  END IF;
  INSERT INTO mg_rating_moments(rating_id,perfect_at) VALUES(NEW.id,moment)
    ON CONFLICT(rating_id) DO UPDATE SET perfect_at=excluded.perfect_at;
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER mg_perfect_rating AFTER INSERT OR UPDATE OF value ON mg_ratings
  FOR EACH ROW EXECUTE FUNCTION mg_track_perfect_rating();
CREATE TABLE IF NOT EXISTS mg_tg_retention_events (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES mg_users(id) ON DELETE CASCADE,
  outbox_id integer NOT NULL REFERENCES mg_telegram_outbox(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK(kind IN ('streak','anniversary','social')),
  source_key text NOT NULL,
  local_day text NOT NULL,
  expires_at timestamp NOT NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  CONSTRAINT mg_tg_retention_day UNIQUE(user_id,local_day),
  CONSTRAINT mg_tg_retention_source UNIQUE(user_id,source_key),
  CONSTRAINT mg_tg_retention_outbox UNIQUE(outbox_id)
);
CREATE INDEX IF NOT EXISTS mg_tg_retention_user_date ON mg_tg_retention_events(user_id,created_at);
ALTER TABLE mg_telegram_outbox DROP CONSTRAINT IF EXISTS mg_telegram_outbox_category_check;
ALTER TABLE mg_telegram_outbox ADD CONSTRAINT mg_telegram_outbox_category_check CHECK(category IN ('site','rating','command','daily','retention'));
ALTER TABLE mg_tg_retention_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE mg_tg_retention_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE mg_rating_moments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE mg_tg_retention_preferences,mg_tg_retention_events,mg_rating_moments FROM PUBLIC;
REVOKE ALL ON SEQUENCE mg_tg_retention_events_id_seq FROM PUBLIC;
DO $$ DECLARE r text; BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r) THEN
      EXECUTE format('REVOKE ALL ON TABLE mg_tg_retention_preferences,mg_tg_retention_events,mg_rating_moments FROM %I',r);
      EXECUTE format('REVOKE ALL ON SEQUENCE mg_tg_retention_events_id_seq FROM %I',r);
    END IF;
  END LOOP;
END $$;
