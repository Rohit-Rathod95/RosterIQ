BEGIN;

CREATE SCHEMA IF NOT EXISTS rosteriq;

SET search_path TO rosteriq;

-- 1. PODS

CREATE TABLE pods (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. EMPLOYEES

CREATE TABLE employees (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pod_id INTEGER NOT NULL REFERENCES pods(id),
    employee_code VARCHAR(20) NOT NULL UNIQUE,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,

    role VARCHAR(20) NOT NULL DEFAULT 'EMPLOYEE'
        CHECK (role IN (
            'EMPLOYEE',
            'POD_LEAD',
            'MANAGER'
        )),

    daily_capacity_minutes INTEGER NOT NULL DEFAULT 480
        CHECK (daily_capacity_minutes > 0),

    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. BRANDS

CREATE TABLE brands (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pod_id INTEGER NOT NULL REFERENCES pods(id),
    name VARCHAR(150) NOT NULL UNIQUE,
    description TEXT,

    operating_calendar VARCHAR(30) NOT NULL
        DEFAULT 'ALL_DAYS'
        CHECK (operating_calendar IN (
            'ALL_DAYS',
            'EXCLUDE_HOLIDAYS',
            'EXCLUDE_SUNDAYS_HOLIDAYS'
        )),

    priority INTEGER NOT NULL DEFAULT 3
        CHECK (priority BETWEEN 1 AND 5),

    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. PROCESSES

CREATE TABLE processes (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(20) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 5. BRAND PROCESSES

CREATE TABLE brand_processes (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    brand_id INTEGER NOT NULL
        REFERENCES brands(id),

    process_id INTEGER NOT NULL
        REFERENCES processes(id),

    min_staff INTEGER NOT NULL DEFAULT 1
        CHECK (min_staff > 0),

    workload_minutes INTEGER NOT NULL DEFAULT 120
        CHECK (workload_minutes > 0),

    operating_calendar VARCHAR(30)
        CHECK (operating_calendar IN (
            'ALL_DAYS',
            'EXCLUDE_HOLIDAYS',
            'EXCLUDE_SUNDAYS_HOLIDAYS'
        )),

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    UNIQUE (brand_id, process_id)
);

-- 6. EMPLOYEE ALLOCATIONS

CREATE TABLE employee_allocations (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    employee_id INTEGER NOT NULL
        REFERENCES employees(id),

    brand_process_id INTEGER NOT NULL
        REFERENCES brand_processes(id),

    allocation_type VARCHAR(20) NOT NULL
        DEFAULT 'PRIMARY'
        CHECK (allocation_type IN (
            'PRIMARY',
            'BACKUP'
        )),

    skill_level INTEGER NOT NULL DEFAULT 3
        CHECK (skill_level BETWEEN 1 AND 5),

    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (employee_id, brand_process_id)
);

-- INDEXES

CREATE INDEX idx_employees_pod
ON employees(pod_id);

CREATE INDEX idx_brands_pod
ON brands(pod_id);

CREATE INDEX idx_brand_processes_process
ON brand_processes(process_id);

CREATE INDEX idx_allocations_brand_process
ON employee_allocations(brand_process_id);

-- Restrict access from public API roles

REVOKE ALL ON SCHEMA rosteriq
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON ALL TABLES IN SCHEMA rosteriq
FROM PUBLIC, anon, authenticated;

COMMIT;