INSERT INTO roles (code, name)
VALUES
    ('STOREKEEPER', 'Storekeeper'),
    ('PROCUREMENT_ANALYST', 'Procurement Analyst'),
    ('ADMIN', 'Administrator')
ON CONFLICT (code) DO NOTHING;

ALTER TABLE reorder_alerts
    ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_reorder_alerts_created_by ON reorder_alerts (created_by);
