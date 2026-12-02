-- September 30, Europe/Moscow. No founding year/age is assumed.
CREATE TABLE IF NOT EXISTS mg_premiere_preferences (
  user_id integer PRIMARY KEY REFERENCES mg_users(id) ON DELETE CASCADE,
  seen_year integer, festive boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS mg_premiere_awards (
  id serial PRIMARY KEY, user_id integer NOT NULL REFERENCES mg_users(id) ON DELETE CASCADE,
  year integer NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS mg_premiere_award_unique ON mg_premiere_awards(user_id,year);
CREATE TABLE IF NOT EXISTS mg_premiere_capsule (
  id serial PRIMARY KEY, user_id integer NOT NULL REFERENCES mg_users(id) ON DELETE CASCADE,
  year integer NOT NULL, movie_id integer NOT NULL REFERENCES mg_movies(id) ON DELETE CASCADE,
  message text NOT NULL CONSTRAINT mg_premiere_message_valid CHECK(char_length(btrim(message)) BETWEEN 10 AND 280),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS mg_premiere_capsule_user_year ON mg_premiere_capsule(user_id,year);
CREATE INDEX IF NOT EXISTS mg_premiere_capsule_year_id ON mg_premiere_capsule(year,id);
ALTER TABLE mg_premiere_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE mg_premiere_awards ENABLE ROW LEVEL SECURITY;
ALTER TABLE mg_premiere_capsule ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE mg_premiere_preferences,mg_premiere_awards,mg_premiere_capsule FROM PUBLIC;
REVOKE ALL ON SEQUENCE mg_premiere_awards_id_seq,mg_premiere_capsule_id_seq FROM PUBLIC;
DO $premiere_security$
DECLARE api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
      EXECUTE format('REVOKE ALL ON TABLE mg_premiere_preferences,mg_premiere_awards,mg_premiere_capsule FROM %I',api_role);
      EXECUTE format('REVOKE ALL ON SEQUENCE mg_premiere_awards_id_seq,mg_premiere_capsule_id_seq FROM %I',api_role);
    END IF;
  END LOOP;
END
$premiere_security$;
