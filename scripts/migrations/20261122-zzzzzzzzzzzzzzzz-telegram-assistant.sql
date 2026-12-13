-- Telegram is an optional, explicitly opted-in delivery channel, never an auth grant.
CREATE TABLE IF NOT EXISTS mg_telegram_connections (
  user_id integer PRIMARY KEY REFERENCES mg_users(id) ON DELETE CASCADE,
  telegram_id text NOT NULL UNIQUE CHECK (telegram_id ~ '^[1-9][0-9]{0,15}$'),
  enabled boolean NOT NULL DEFAULT false,
  site_notifications boolean NOT NULL DEFAULT true,
  friend_ratings boolean NOT NULL DEFAULT true,
  share_ratings boolean NOT NULL DEFAULT false,
  started_at timestamp NOT NULL DEFAULT now(),
  last_sent_at timestamp
);
CREATE TABLE IF NOT EXISTS mg_telegram_updates (
  update_id bigint PRIMARY KEY,
  telegram_id text NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mg_telegram_update_chat_date ON mg_telegram_updates(telegram_id,created_at);
ALTER TABLE mg_notifications ADD COLUMN IF NOT EXISTS event_type text NOT NULL DEFAULT 'site';
CREATE TABLE IF NOT EXISTS mg_telegram_outbox (
  id serial PRIMARY KEY,
  user_id integer REFERENCES mg_users(id) ON DELETE CASCADE,
  chat_id text NOT NULL,
  category text NOT NULL CHECK (category IN ('site','rating','command')),
  notification_id integer REFERENCES mg_notifications(id) ON DELETE CASCADE,
  payload jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sending','sent','dead')),
  attempts integer NOT NULL DEFAULT 0,
  available_at timestamp NOT NULL DEFAULT now(),
  locked_until timestamp,
  lease text,
  created_at timestamp NOT NULL DEFAULT now(),
  finished_at timestamp,
  CONSTRAINT mg_telegram_notice_once UNIQUE(notification_id)
);
CREATE INDEX IF NOT EXISTS mg_telegram_outbox_due ON mg_telegram_outbox(status,available_at);

-- All existing producers (including transaction-only paths) are covered atomically.
-- Nothing is backfilled: starting or resuming never sends old site notifications.
CREATE OR REPLACE FUNCTION mg_queue_telegram_notice() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_catalog AS $$
BEGIN
  INSERT INTO mg_telegram_outbox(user_id,chat_id,category,notification_id)
    SELECT NEW.user_id,c.telegram_id,
      CASE WHEN NEW.event_type='friend_rating' THEN 'rating' ELSE 'site' END, NEW.id
    FROM mg_telegram_connections c JOIN mg_users u ON u.id=c.user_id
    WHERE c.user_id=NEW.user_id AND c.enabled AND NOT u.is_suspended
      AND ((NEW.event_type='friend_rating' AND c.friend_ratings) OR
           (NEW.event_type<>'friend_rating' AND c.site_notifications));
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER mg_telegram_notice AFTER INSERT ON mg_notifications
  FOR EACH ROW EXECUTE FUNCTION mg_queue_telegram_notice();

-- First rating only: editing a score cannot spam friends. Sharing is separately opt-in.
CREATE OR REPLACE FUNCTION mg_friend_rating_notice() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_catalog AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM mg_telegram_connections WHERE user_id=NEW.user_id AND share_ratings) THEN
    RETURN NEW;
  END IF;
  INSERT INTO mg_notifications(user_id,actor_id,message,link,event_type)
    SELECT DISTINCT peer.id,NEW.user_id,
      actor.username || ' оценил(а) «' || left(m.title,180) || '» на ' || NEW.value || '/10. Обсудим?',
      '/movie/' || NEW.movie_id,'friend_rating'
    FROM mg_friendships f
    JOIN mg_users peer ON peer.id=CASE WHEN f.from_id=NEW.user_id THEN f.to_id ELSE f.from_id END
    JOIN mg_users actor ON actor.id=NEW.user_id
    JOIN mg_movies m ON m.id=NEW.movie_id
    WHERE (f.from_id=NEW.user_id OR f.to_id=NEW.user_id) AND f.status='accepted'
      AND peer.id<>NEW.user_id AND NOT peer.is_suspended AND NOT actor.is_suspended;
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER mg_friend_rating_notice AFTER INSERT ON mg_ratings
  FOR EACH ROW EXECUTE FUNCTION mg_friend_rating_notice();

ALTER TABLE mg_telegram_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE mg_telegram_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE mg_telegram_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE mg_telegram_connections,mg_telegram_updates,mg_telegram_outbox FROM PUBLIC;
REVOKE ALL ON SEQUENCE mg_telegram_outbox_id_seq FROM PUBLIC;
REVOKE ALL ON FUNCTION mg_queue_telegram_notice(),mg_friend_rating_notice() FROM PUBLIC;
DO $$ DECLARE api_role text; BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
      EXECUTE format('REVOKE ALL ON TABLE mg_telegram_connections,mg_telegram_updates,mg_telegram_outbox FROM %I',api_role);
      EXECUTE format('REVOKE ALL ON SEQUENCE mg_telegram_outbox_id_seq FROM %I',api_role);
    END IF;
  END LOOP;
END $$;
