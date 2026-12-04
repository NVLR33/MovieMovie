-- Private reports: only the application server may submit/read/review them.
CREATE TABLE IF NOT EXISTS mg_issue_reports (
  id serial PRIMARY KEY,
  user_id integer REFERENCES mg_users(id) ON DELETE SET NULL,
  movie_id integer REFERENCES mg_movies(id) ON DELETE SET NULL,
  movie_title text,
  kind text NOT NULL CHECK (kind IN ('metadata','playback','display','functionality','other')),
  description text NOT NULL CHECK (length(btrim(description)) BETWEEN 10 AND 3000),
  page_path text NOT NULL CHECK (length(page_path) <= 300 AND page_path ~ '^/[A-Za-z0-9_/-]*$' AND position('//' in page_path)=0),
  submission_id text NOT NULL,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','resolved','dismissed')),
  note text NOT NULL DEFAULT '' CHECK (length(note)<=1000),
  reviewer_id integer REFERENCES mg_users(id) ON DELETE SET NULL,
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now(),
  CONSTRAINT mg_issue_report_submission UNIQUE(user_id,submission_id),
  CONSTRAINT mg_issue_report_resolution CHECK (status NOT IN ('resolved','dismissed') OR length(btrim(note))>=3)
);
CREATE INDEX IF NOT EXISTS mg_issue_report_status_date ON mg_issue_reports(status,created_at);
CREATE INDEX IF NOT EXISTS mg_issue_report_user_date ON mg_issue_reports(user_id,created_at);
ALTER TABLE mg_issue_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE mg_issue_reports FROM PUBLIC;
REVOKE ALL ON SEQUENCE mg_issue_reports_id_seq FROM PUBLIC;
DO $$ DECLARE api_role text; BEGIN
  FOREACH api_role IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=api_role) THEN
      EXECUTE format('REVOKE ALL ON TABLE mg_issue_reports FROM %I',api_role);
      EXECUTE format('REVOKE ALL ON SEQUENCE mg_issue_reports_id_seq FROM %I',api_role);
    END IF;
  END LOOP;
END $$;
