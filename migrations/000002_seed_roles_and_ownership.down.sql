DROP INDEX IF EXISTS idx_reorder_alerts_created_by;

ALTER TABLE reorder_alerts
    DROP COLUMN IF EXISTS created_by;
