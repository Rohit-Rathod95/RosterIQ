BEGIN;

SET LOCAL search_path TO rosteriq;

CREATE TABLE coverage_requirements (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    brand_process_id INTEGER NOT NULL
        REFERENCES brand_processes(id),

    day_of_week INTEGER
        CHECK (day_of_week BETWEEN 0 AND 6),

    specific_date DATE,

    min_staff INTEGER NOT NULL
        CHECK (min_staff >= 0),

    workload_minutes INTEGER
        CHECK (workload_minutes > 0),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (
        (day_of_week IS NOT NULL AND specific_date IS NULL)
        OR
        (day_of_week IS NULL AND specific_date IS NOT NULL)
    ),

    UNIQUE (brand_process_id, day_of_week),
    UNIQUE (brand_process_id, specific_date)
); 


CREATE TABLE public_holidays (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    holiday_date DATE NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    description TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE employee_weekly_offs (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    employee_id INTEGER NOT NULL
        REFERENCES employees(id),

    day_of_week INTEGER NOT NULL
        CHECK (day_of_week BETWEEN 0 AND 6),

    off_type VARCHAR(20) NOT NULL DEFAULT 'PREFERRED'
        CHECK (off_type IN (
            'FIXED',
            'PREFERRED'
        )),

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (employee_id, day_of_week)
);  

CREATE TABLE employee_leaves (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    employee_id INTEGER NOT NULL
        REFERENCES employees(id),

    start_date DATE NOT NULL,
    end_date DATE NOT NULL,

    leave_type VARCHAR(30) NOT NULL
        CHECK (leave_type IN (
            'CASUAL_LEAVE',
            'SICK_LEAVE',
            'EARNED_LEAVE',
            'COMP_OFF',
            'OTHER'
        )),

    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN (
            'PENDING',
            'APPROVED',
            'REJECTED',
            'CANCELLED'
        )),

    reason TEXT,

    approved_by INTEGER REFERENCES employees(id),
    approved_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (end_date >= start_date)
);

ALTER TABLE employees
ADD COLUMN weekly_rest_days INTEGER NOT NULL DEFAULT 1
    CHECK (weekly_rest_days BETWEEN 1 AND 6),

ADD COLUMN max_consecutive_work_days INTEGER NOT NULL DEFAULT 6
    CHECK (max_consecutive_work_days BETWEEN 1 AND 7);

ALTER TABLE brand_processes
ADD COLUMN window_start TIME,
ADD COLUMN window_end TIME,

ADD CONSTRAINT valid_process_window CHECK (
    (window_start IS NULL AND window_end IS NULL)
    OR
    (
        window_start IS NOT NULL
        AND window_end IS NOT NULL
        AND window_end > window_start
    )
);

CREATE INDEX idx_coverage_brand_process
ON coverage_requirements(brand_process_id);

CREATE INDEX idx_leaves_employee_dates
ON employee_leaves(employee_id, start_date, end_date)
WHERE status = 'APPROVED';

REVOKE ALL ON ALL TABLES IN SCHEMA rosteriq
FROM PUBLIC, anon, authenticated;

COMMIT;