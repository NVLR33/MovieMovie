-- Private day/month only: no birth year or age is collected.
CREATE TABLE IF NOT EXISTS mg_birthday_profiles (
  user_id integer PRIMARY KEY REFERENCES mg_users(id) ON DELETE CASCADE,
  day integer, month integer,
  visibility text NOT NULL DEFAULT 'hidden' CONSTRAINT mg_birthday_visibility_valid CHECK (visibility IN ('hidden','friends','all')),
  calendar boolean NOT NULL DEFAULT false,
  timezone text NOT NULL DEFAULT 'UTC', festive boolean NOT NULL DEFAULT true,
  changed_at timestamptz, seen_year integer,
  CONSTRAINT mg_birthday_date_valid CHECK ((day IS NULL AND month IS NULL) OR (day IS NOT NULL AND month IS NOT NULL AND month BETWEEN 1 AND 12 AND day BETWEEN 1 AND CASE WHEN month=2 THEN 29 WHEN month IN (4,6,9,11) THEN 30 ELSE 31 END))
);
CREATE INDEX IF NOT EXISTS mg_birthday_month_user ON mg_birthday_profiles(month,user_id);
CREATE TABLE IF NOT EXISTS mg_birthday_awards (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES mg_users(id) ON DELETE CASCADE,
  year integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS mg_birthday_award_unique ON mg_birthday_awards(user_id,year);
ALTER TABLE mg_birthday_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE mg_birthday_awards ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE mg_birthday_profiles,mg_birthday_awards FROM PUBLIC;
REVOKE ALL ON SEQUENCE mg_birthday_awards_id_seq FROM PUBLIC;
DO $birthday_security$
DECLARE api_role text;
BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
      EXECUTE format('REVOKE ALL ON TABLE mg_birthday_profiles,mg_birthday_awards FROM %I',api_role);
      EXECUTE format('REVOKE ALL ON SEQUENCE mg_birthday_awards_id_seq FROM %I',api_role);
    END IF;
  END LOOP;
END
$birthday_security$;
