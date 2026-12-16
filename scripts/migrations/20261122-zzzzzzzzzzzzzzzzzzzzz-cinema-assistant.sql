-- Private, short-lived confirmations. A query can only propose; a separate explicit claim writes.
CREATE TABLE IF NOT EXISTS mg_cinema_assistant_drafts (
  id text PRIMARY KEY,
  user_id integer NOT NULL REFERENCES mg_users(id) ON DELETE CASCADE,
  movie_id integer NOT NULL REFERENCES mg_movies(id) ON DELETE CASCADE,
  action text NOT NULL CHECK(action IN ('watch','rate','comment','bookmark')),
  payload jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','done','failed')),
  created_at timestamp NOT NULL DEFAULT timezone('UTC',now()),
  expires_at timestamp NOT NULL
);
CREATE INDEX IF NOT EXISTS mg_cinema_assistant_owner_date ON mg_cinema_assistant_drafts(user_id,created_at);
CREATE INDEX IF NOT EXISTS mg_cinema_assistant_expiry ON mg_cinema_assistant_drafts(expires_at);
ALTER TABLE mg_cinema_assistant_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON mg_cinema_assistant_drafts FROM PUBLIC;
DO $$ DECLARE r text; BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r) THEN
      EXECUTE format('REVOKE ALL ON mg_cinema_assistant_drafts FROM %I',r);
    END IF;
  END LOOP;
END $$;
