-- Additive identities: never merge accounts based on matching emails.
CREATE TABLE IF NOT EXISTS mg_account_identities (
 id serial PRIMARY KEY, user_id integer NOT NULL REFERENCES mg_users(id) ON DELETE CASCADE,
 provider text NOT NULL, subject text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS mg_identity_subject_unique ON mg_account_identities(provider,subject);
CREATE UNIQUE INDEX IF NOT EXISTS mg_identity_user_provider_unique ON mg_account_identities(user_id,provider);
-- Do not silently choose a winner if a legacy database has ambiguous identities.
INSERT INTO mg_account_identities(user_id,provider,subject)
 SELECT id,'telegram',telegram_id FROM mg_users WHERE telegram_id IS NOT NULL
 ON CONFLICT(user_id,provider) DO NOTHING;
INSERT INTO mg_account_identities(user_id,provider,subject)
 SELECT id,'yandex',provider_id FROM mg_users WHERE provider='yandex' AND provider_id IS NOT NULL
 ON CONFLICT(user_id,provider) DO NOTHING;
CREATE TABLE IF NOT EXISTS mg_account_challenges (
 id serial PRIMARY KEY, user_id integer NOT NULL REFERENCES mg_users(id) ON DELETE CASCADE,
 purpose text NOT NULL, token_hash text NOT NULL, target text NOT NULL, password_hash text,
 session_hash text NOT NULL, session_version integer NOT NULL,
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 attempts integer NOT NULL DEFAULT 0, sends integer NOT NULL DEFAULT 1, window_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS mg_account_challenge_user_purpose ON mg_account_challenges(user_id,purpose);
CREATE UNIQUE INDEX IF NOT EXISTS mg_account_challenge_token ON mg_account_challenges(token_hash);
ALTER TABLE mg_account_identities ENABLE ROW LEVEL SECURITY;
ALTER TABLE mg_account_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE mg_account_identities,mg_account_challenges FROM PUBLIC;
REVOKE ALL ON SEQUENCE mg_account_identities_id_seq,mg_account_challenges_id_seq FROM PUBLIC;
DO $account_security$
DECLARE api_role text;
BEGIN
 FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
   EXECUTE format('REVOKE ALL ON TABLE mg_account_identities,mg_account_challenges FROM %I',api_role);
   EXECUTE format('REVOKE ALL ON SEQUENCE mg_account_identities_id_seq,mg_account_challenges_id_seq FROM %I',api_role);
  END IF;
 END LOOP;
END
$account_security$;
