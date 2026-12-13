-- Clear the shared inbox without deleting recommendation/collectible history.
-- No old notifications are hidden or marked read by this migration.
ALTER TABLE mg_notifications ADD COLUMN IF NOT EXISTS cleared_at timestamp;
