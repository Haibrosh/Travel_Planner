-- ==========================================
-- 3. PIPELINE LOG
-- ==========================================

CREATE TABLE IF NOT EXISTS analytics.pipeline_log (
    pipeline_run_id       BIGSERIAL PRIMARY KEY,
    run_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    source                VARCHAR(50) NOT NULL,

    records_fetched       INTEGER NOT NULL DEFAULT 0,
    records_quarantined   INTEGER NOT NULL DEFAULT 0,
    duplicates_merged     INTEGER NOT NULL DEFAULT 0,
    records_loaded        INTEGER NOT NULL DEFAULT 0,

    errors                TEXT
);