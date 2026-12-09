BEGIN;

SET LOCAL search_path TO rosteriq;

CREATE TABLE repair_proposals (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    roster_id INTEGER NOT NULL
        REFERENCES rosters(id) ON DELETE CASCADE,

    conflict_id INTEGER
        REFERENCES roster_conflicts(id),

    base_revision INTEGER NOT NULL
        CHECK (base_revision > 0),

    title VARCHAR(200) NOT NULL,
    explanation TEXT NOT NULL,

    strategy VARCHAR(30) NOT NULL
        CHECK (strategy IN (
            'BACKUP_ASSIGNMENT',
            'EMPLOYEE_SWAP',
            'WEEKLY_OFF_RESCHEDULE',
            'MULTI_STEP_REPAIR',
            'MANUAL'
        )),

    proposed_changes JSONB NOT NULL
        CHECK (jsonb_typeof(proposed_changes) = 'array'),

    impact_summary JSONB NOT NULL DEFAULT '{}'::JSONB,

    validation_result JSONB NOT NULL DEFAULT '{}'::JSONB,

    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN (
            'PENDING',
            'APPROVED',
            'REJECTED',
            'APPLIED',
            'EXPIRED',
            'FAILED'
        )),

    requested_by INTEGER REFERENCES employees(id),
    approved_by INTEGER REFERENCES employees(id),

    approved_at TIMESTAMPTZ,
    applied_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
); 
CREATE TABLE notification_events (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    roster_id INTEGER
        REFERENCES rosters(id),

    event_type VARCHAR(50) NOT NULL
        CHECK (event_type IN (
            'roster.published',
            'roster.updated',
            'roster.conflict.detected',
            'leave.approved'
        )),

    payload JSONB NOT NULL DEFAULT '{}'::JSONB,

    idempotency_key VARCHAR(255) NOT NULL UNIQUE,

    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN (
            'PENDING',
            'PROCESSING',
            'COMPLETED',
            'FAILED'
        )),

    attempts INTEGER NOT NULL DEFAULT 0
        CHECK (attempts >= 0),

    max_attempts INTEGER NOT NULL DEFAULT 3
        CHECK (max_attempts > 0),

    last_error TEXT,

    next_retry_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    processing_started_at TIMESTAMPTZ,
    processed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
); 

CREATE INDEX idx_repair_proposals_roster
ON repair_proposals(roster_id, status);

CREATE INDEX idx_repair_proposals_conflict
ON repair_proposals(conflict_id);

CREATE INDEX idx_notification_pending
ON notification_events(next_retry_at)
WHERE status IN ('PENDING', 'FAILED');

CREATE INDEX idx_notification_roster
ON notification_events(roster_id);

REVOKE ALL ON ALL TABLES IN SCHEMA rosteriq
FROM PUBLIC, anon, authenticated;

COMMIT;