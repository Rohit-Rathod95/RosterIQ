BEGIN;

SET LOCAL search_path TO rosteriq;

CREATE TABLE rosters (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    name VARCHAR(150) NOT NULL,

    month INTEGER NOT NULL
        CHECK (month BETWEEN 1 AND 12),

    year INTEGER NOT NULL
        CHECK (year BETWEEN 2000 AND 2100),

    version INTEGER NOT NULL DEFAULT 1
        CHECK (version > 0),

    revision INTEGER NOT NULL DEFAULT 1
        CHECK (revision > 0),

    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN (
            'DRAFT',
            'PUBLISHED',
            'ARCHIVED'
        )),

    generation_method VARCHAR(30) NOT NULL
        DEFAULT 'GREEDY'
        CHECK (generation_method IN (
            'GREEDY',
            'GREEDY_OPTIMIZED',
            'MANUAL'
        )),

    generated_by INTEGER REFERENCES employees(id),

    published_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (month, year, version)
);

CREATE UNIQUE INDEX idx_one_published_roster
ON rosters(year, month)
WHERE status = 'PUBLISHED';  

CREATE TABLE roster_days (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    roster_id INTEGER NOT NULL
        REFERENCES rosters(id) ON DELETE CASCADE,

    employee_id INTEGER NOT NULL
        REFERENCES employees(id),

    roster_date DATE NOT NULL,

    day_status VARCHAR(20) NOT NULL
        CHECK (day_status IN (
            'WORKING',
            'WEEKLY_OFF',
            'LEAVE',
            'COMP_OFF',
            'HOLIDAY',
            'UNASSIGNED'
        )),

    is_locked BOOLEAN NOT NULL DEFAULT FALSE,

    notes TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (roster_id, employee_id, roster_date)
);  

CREATE TABLE roster_assignments (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    roster_day_id INTEGER NOT NULL
        REFERENCES roster_days(id) ON DELETE CASCADE,

    brand_process_id INTEGER NOT NULL
        REFERENCES brand_processes(id),

    assigned_minutes INTEGER NOT NULL
        CHECK (assigned_minutes > 0),

    start_time TIME,
    end_time TIME,

    assignment_type VARCHAR(20) NOT NULL
        DEFAULT 'PRIMARY'
        CHECK (assignment_type IN (
            'PRIMARY',
            'BACKUP'
        )),

    assignment_source VARCHAR(20) NOT NULL
        DEFAULT 'GENERATED'
        CHECK (assignment_source IN (
            'GENERATED',
            'MANUAL',
            'REPAIR'
        )),

    is_locked BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (roster_day_id, brand_process_id),

    CHECK (
        (start_time IS NULL AND end_time IS NULL)
        OR
        (
            start_time IS NOT NULL
            AND end_time IS NOT NULL
            AND end_time > start_time
            AND EXTRACT(
                EPOCH FROM (end_time - start_time)
            ) = assigned_minutes * 60
        )
    )
);  


CREATE TABLE roster_conflicts (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    roster_id INTEGER NOT NULL
        REFERENCES rosters(id) ON DELETE CASCADE,

    employee_id INTEGER
        REFERENCES employees(id),

    brand_process_id INTEGER
        REFERENCES brand_processes(id),

    conflict_date DATE NOT NULL,

    conflict_type VARCHAR(40) NOT NULL
        CHECK (conflict_type IN (
            'COVERAGE_SHORTAGE',
            'CAPACITY_EXCEEDED',
            'SHIFT_OVERLAP',
            'LEAVE_CONFLICT',
            'WEEKLY_REST_VIOLATION',
            'INELIGIBLE_ASSIGNMENT',
            'CLOSED_PROCESS',
            'PREFERENCE_VIOLATION',
            'LOCKED_ASSIGNMENT_CONFLICT',
            'STATUS_MISMATCH'
        )),

    severity VARCHAR(20) NOT NULL
        CHECK (severity IN (
            'CRITICAL',
            'WARNING',
            'INFO'
        )),

    description TEXT NOT NULL,

    details JSONB NOT NULL DEFAULT '{}'::JSONB,

    status VARCHAR(20) NOT NULL DEFAULT 'OPEN'
        CHECK (status IN (
            'OPEN',
            'RESOLVED'
        )),

    resolved_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);  


CREATE INDEX idx_roster_days_date
ON roster_days(roster_id, roster_date);

CREATE INDEX idx_roster_days_employee
ON roster_days(employee_id, roster_date);

CREATE INDEX idx_roster_assignments_process
ON roster_assignments(brand_process_id);

CREATE INDEX idx_roster_conflicts_status
ON roster_conflicts(roster_id, status, severity);

CREATE INDEX idx_roster_conflicts_date
ON roster_conflicts(roster_id, conflict_date);

REVOKE ALL ON ALL TABLES IN SCHEMA rosteriq
FROM PUBLIC, anon, authenticated;

COMMIT;