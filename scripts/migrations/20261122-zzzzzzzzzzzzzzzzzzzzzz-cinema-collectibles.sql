-- Original collectible artifacts. No changes to existing watches, XP or balances.
CREATE TABLE IF NOT EXISTS mg_cinema_collectibles (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES mg_users(id) ON DELETE CASCADE,
  collectible_id text NOT NULL,
  earned_at timestamp NOT NULL DEFAULT now(),
  slot integer,
  CONSTRAINT mg_collectible_slot_range CHECK (slot IS NULL OR slot BETWEEN 1 AND 3)
);
CREATE UNIQUE INDEX IF NOT EXISTS mg_collectible_owner_item ON mg_cinema_collectibles(user_id, collectible_id);
CREATE UNIQUE INDEX IF NOT EXISTS mg_collectible_owner_slot ON mg_cinema_collectibles(user_id, slot);
ALTER TABLE mg_cinema_collectibles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE mg_cinema_collectibles FROM PUBLIC;
REVOKE ALL ON SEQUENCE mg_cinema_collectibles_id_seq FROM PUBLIC;
DO $$ DECLARE r text; BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=r) THEN
      EXECUTE format('REVOKE ALL ON TABLE mg_cinema_collectibles FROM %I',r);
      EXECUTE format('REVOKE ALL ON SEQUENCE mg_cinema_collectibles_id_seq FROM %I',r);
    END IF;
  END LOOP;
END $$;
