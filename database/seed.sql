BEGIN;

SET LOCAL search_path TO rosteriq;

INSERT INTO pods (name, description)
VALUES
    ('POD Alpha', 'Beauty and personal care brands'),
    ('POD Beta', 'Fashion and lifestyle brands'),
    ('POD Gamma', 'Health, food and home brands');  

INSERT INTO employees (
    pod_id,
    employee_code,
    full_name,
    email,
    role,
    daily_capacity_minutes
)
SELECT
    p.id,
    'EMP' || LPAD(n::TEXT, 3, '0'),
    names[n],
    'employee' || n || '@example.com',

    CASE
        WHEN n IN (1, 8, 14) THEN 'POD_LEAD'
        ELSE 'EMPLOYEE'
    END,

    480

FROM generate_series(1, 32) AS g(n)

CROSS JOIN (
    SELECT ARRAY[
        'Rahul Sharma',
        'Priya Verma',
        'Amit Patel',
        'Sneha Joshi',
        'Rohan Mehta',
        'Anjali Singh',
        'Vikram Rao',
        'Neha Gupta',
        'Arjun Deshmukh',
        'Pooja Shah',
        'Karan Malhotra',
        'Simran Kaur',
        'Aditya Kulkarni',
        'Riya Agarwal',
        'Sahil Jain',
        'Meera Iyer',
        'Akash Yadav',
        'Kavya Nair',
        'Manish Kumar',
        'Divya Mishra',
        'Nikhil Soni',
        'Tanvi Patil',
        'Siddharth Roy',
        'Ishita Das',
        'Varun Bhat',
        'Ananya Bose',
        'Harsh Kapoor',
        'Shreya Pandey',
        'Dev Chavan',
        'Aditi More',
        'Yash Thakur',
        'Sakshi Pawar'
    ] AS names
) AS employee_names

JOIN pods p ON p.name = CASE
    WHEN n BETWEEN 1 AND 7
        OR n BETWEEN 17 AND 18
        OR n BETWEEN 27 AND 28
        THEN 'POD Alpha'

    WHEN n BETWEEN 8 AND 13
        OR n BETWEEN 19 AND 23
        OR n BETWEEN 29 AND 30
        THEN 'POD Beta'

    ELSE 'POD Gamma'
END; 

INSERT INTO processes (code, name, description)
VALUES
(
    'CS',
    'Customer Support',
    'Customer queries, complaints and support tickets'
),
(
    'ACC',
    'Abandoned Cart Calling',
    'Contact customers to recover abandoned orders'
),
(
    'NDR',
    'Non-Delivery Report',
    'Resolve failed delivery and shipment issues'
),
(
    'RET',
    'Retention',
    'Customer retention and repeat purchases'
);

INSERT INTO brands (
    pod_id,
    name,
    operating_calendar,
    priority
)
SELECT
    p.id,
    b.brand_name,
    b.calendar,
    b.priority

FROM (
    VALUES
    ('GlowSkin', 'POD Alpha', 'ALL_DAYS', 5),
    ('PureBeauty', 'POD Alpha', 'ALL_DAYS', 4),
    ('HerbalGlow', 'POD Alpha', 'EXCLUDE_HOLIDAYS', 3),
    ('SkinCraft', 'POD Alpha', 'ALL_DAYS', 4),
    ('NatureBloom', 'POD Alpha', 'EXCLUDE_SUNDAYS_HOLIDAYS', 2),
    ('FreshAura', 'POD Alpha', 'ALL_DAYS', 3),
    ('CarePlus', 'POD Alpha', 'EXCLUDE_HOLIDAYS', 3),

    ('UrbanWear', 'POD Beta', 'ALL_DAYS', 5),
    ('StyleHub', 'POD Beta', 'ALL_DAYS', 4),
    ('TrendStreet', 'POD Beta', 'EXCLUDE_HOLIDAYS', 3),
    ('ClassicFit', 'POD Beta', 'EXCLUDE_SUNDAYS_HOLIDAYS', 2),
    ('StreetMode', 'POD Beta', 'ALL_DAYS', 4),
    ('FashionNest', 'POD Beta', 'ALL_DAYS', 3),

    ('NutriLife', 'POD Gamma', 'ALL_DAYS', 5),
    ('HealthyBite', 'POD Gamma', 'EXCLUDE_HOLIDAYS', 3),
    ('HomeEase', 'POD Gamma', 'EXCLUDE_SUNDAYS_HOLIDAYS', 2),

    ('BeautyBox', 'POD Alpha', 'ALL_DAYS', 5),
    ('FitWear', 'POD Beta', 'ALL_DAYS', 4),
    ('MegaFashion', 'POD Beta', 'ALL_DAYS', 5),
    ('Wellness360', 'POD Gamma', 'ALL_DAYS', 5)

) AS b(brand_name, pod_name, calendar, priority)

JOIN pods p ON p.name = b.pod_name; 

INSERT INTO brand_processes (
    brand_id,
    process_id,
    min_staff,
    workload_minutes,
    window_start,
    window_end
)
SELECT
    b.id,
    p.id,

    CASE
        WHEN b.name IN ('MegaFashion', 'Wellness360')
            AND p.code = 'CS'
        THEN 2
        ELSE 1
    END,

    CASE
        WHEN p.code = 'CS' THEN 180
        WHEN p.code = 'ACC' THEN 90
        WHEN p.code = 'NDR' THEN 90
        WHEN p.code = 'RET' THEN 60
    END,

    CASE p.code
        WHEN 'CS' THEN TIME '09:00'
        WHEN 'ACC' THEN TIME '12:00'
        WHEN 'NDR' THEN TIME '14:00'
        WHEN 'RET' THEN TIME '15:30'
    END,

    CASE p.code
        WHEN 'CS' THEN TIME '12:00'
        WHEN 'ACC' THEN TIME '13:30'
        WHEN 'NDR' THEN TIME '15:30'
        WHEN 'RET' THEN TIME '16:30'
    END

FROM brands b
CROSS JOIN processes p; 

WITH brand_mapping AS (
    SELECT *
    FROM (
        VALUES
        (1, 'GlowSkin'),
        (2, 'PureBeauty'),
        (3, 'HerbalGlow'),
        (4, 'SkinCraft'),
        (5, 'NatureBloom'),
        (6, 'FreshAura'),
        (7, 'CarePlus'),
        (8, 'UrbanWear'),
        (9, 'StyleHub'),
        (10, 'TrendStreet'),
        (11, 'ClassicFit'),
        (12, 'StreetMode'),
        (13, 'FashionNest'),
        (14, 'NutriLife'),
        (15, 'HealthyBite'),
        (16, 'HomeEase')
    ) AS m(employee_number, brand_name)
)

INSERT INTO employee_allocations (
    employee_id,
    brand_process_id,
    allocation_type,
    skill_level
)
SELECT
    e.id,
    bp.id,
    'PRIMARY',
    5

FROM brand_mapping m

JOIN employees e
    ON e.employee_code =
        'EMP' || LPAD(m.employee_number::TEXT, 3, '0')

JOIN brands b ON b.name = m.brand_name

JOIN brand_processes bp ON bp.brand_id = b.id; 

INSERT INTO employee_allocations (
    employee_id,
    brand_process_id,
    allocation_type,
    skill_level
)
SELECT
    e.id,
    bp.id,
    'PRIMARY',
    5

FROM (
    VALUES
    (17, 'BeautyBox', 'CS'),
    (17, 'BeautyBox', 'ACC'),
    (18, 'BeautyBox', 'NDR'),
    (18, 'BeautyBox', 'RET'),

    (19, 'FitWear', 'CS'),
    (19, 'FitWear', 'ACC'),
    (20, 'FitWear', 'NDR'),
    (20, 'FitWear', 'RET'),

    (21, 'MegaFashion', 'CS'),
    (22, 'MegaFashion', 'CS'),
    (22, 'MegaFashion', 'ACC'),
    (23, 'MegaFashion', 'NDR'),
    (23, 'MegaFashion', 'RET'),

    (24, 'Wellness360', 'CS'),
    (25, 'Wellness360', 'CS'),
    (25, 'Wellness360', 'ACC'),
    (26, 'Wellness360', 'NDR'),
    (26, 'Wellness360', 'RET')

) AS m(employee_number, brand_name, process_code)

JOIN employees e
    ON e.employee_code =
        'EMP' || LPAD(m.employee_number::TEXT, 3, '0')

JOIN brands b ON b.name = m.brand_name

JOIN processes p ON p.code = m.process_code

JOIN brand_processes bp
    ON bp.brand_id = b.id
    AND bp.process_id = p.id; 

INSERT INTO employee_allocations (
    employee_id,
    brand_process_id,
    allocation_type,
    skill_level
)
SELECT
    e.id,
    bp.id,
    'BACKUP',
    3

FROM employees e

JOIN brands b ON b.pod_id = e.pod_id

JOIN brand_processes bp ON bp.brand_id = b.id

WHERE e.employee_code IN (
    'EMP027',
    'EMP028',
    'EMP029',
    'EMP030',
    'EMP031',
    'EMP032'
);

INSERT INTO employee_allocations (
    employee_id,
    brand_process_id,
    allocation_type,
    skill_level
)
SELECT
    e.id,
    bp.id,
    'BACKUP',
    4

FROM employees e

CROSS JOIN brand_processes bp

JOIN brands b ON b.id = bp.brand_id

JOIN processes p ON p.id = bp.process_id

WHERE
    (
        e.employee_code = 'EMP027'
        AND b.name = 'UrbanWear'
    )
    OR
    (
        e.employee_code = 'EMP029'
        AND b.name = 'NutriLife'
    )

ON CONFLICT (employee_id, brand_process_id)
DO NOTHING;  

INSERT INTO employee_weekly_offs (
    employee_id,
    day_of_week,
    off_type
)
SELECT
    id,

    CASE
        WHEN employee_code IN (
            'EMP001',
            'EMP008',
            'EMP014'
        ) THEN 0

        ELSE
            SUBSTRING(employee_code FROM 4)::INTEGER % 7
    END,

    CASE
        WHEN employee_code IN (
            'EMP001',
            'EMP008',
            'EMP014'
        ) THEN 'FIXED'

        ELSE 'PREFERRED'
    END

FROM employees;

INSERT INTO employee_weekly_offs (
    employee_id,
    day_of_week,
    off_type
)
SELECT
    id,
    CASE
        WHEN employee_code IN (
            'EMP001',
            'EMP008',
            'EMP014'
        ) THEN 0
        ELSE
            SUBSTRING(employee_code FROM 4)::INTEGER % 7
    END,
    CASE
        WHEN employee_code IN (
            'EMP001',
            'EMP008',
            'EMP014'
        ) THEN 'FIXED'
        ELSE 'PREFERRED'
    END
FROM employees
ON CONFLICT (employee_id, day_of_week)
DO NOTHING;

INSERT INTO public_holidays (
    holiday_date,
    name,
    description
)
VALUES
(
    '2027-01-01',
    'New Year',
    'Demo company holiday'
),
(
    '2027-01-14',
    'Makar Sankranti',
    'Demo company holiday'
),
(
    '2027-01-26',
    'Republic Day',
    'Demo company holiday'
); 

INSERT INTO employee_leaves (
    employee_id,
    start_date,
    end_date,
    leave_type,
    status,
    reason
)
SELECT
    e.id,
    l.start_date::DATE,
    l.end_date::DATE,
    l.leave_type,
    l.status,
    l.reason

FROM (
    VALUES
    (
        'EMP001',
        '2027-01-05',
        '2027-01-07',
        'CASUAL_LEAVE',
        'APPROVED',
        'Personal leave'
    ),
    (
        'EMP008',
        '2027-01-10',
        '2027-01-11',
        'SICK_LEAVE',
        'APPROVED',
        'Medical leave'
    ),
    (
        'EMP014',
        '2027-01-15',
        '2027-01-15',
        'COMP_OFF',
        'APPROVED',
        'Compensatory off'
    ),
    (
        'EMP021',
        '2027-01-20',
        '2027-01-22',
        'EARNED_LEAVE',
        'APPROVED',
        'Planned leave'
    ),
    (
        'EMP027',
        '2027-01-06',
        '2027-01-06',
        'CASUAL_LEAVE',
        'APPROVED',
        'Backup unavailable'
    ),
    (
        'EMP028',
        '2027-01-06',
        '2027-01-06',
        'COMP_OFF',
        'APPROVED',
        'Backup unavailable'
    ),
    (
        'EMP005',
        '2027-01-18',
        '2027-01-19',
        'CASUAL_LEAVE',
        'PENDING',
        'Awaiting approval'
    )

) AS l(
    employee_code,
    start_date,
    end_date,
    leave_type,
    status,
    reason
)

JOIN employees e
    ON e.employee_code = l.employee_code; 


-- Every Monday, UrbanWear requires additional CS staff.

INSERT INTO coverage_requirements (
    brand_process_id,
    day_of_week,
    min_staff
)
SELECT
    bp.id,
    1,
    2

FROM brand_processes bp

JOIN brands b ON b.id = bp.brand_id
JOIN processes p ON p.id = bp.process_id

WHERE b.name = 'UrbanWear'
AND p.code = 'CS';


-- Special sale: MegaFashion requires three CS staff.

INSERT INTO coverage_requirements (
    brand_process_id,
    specific_date,
    min_staff
)
SELECT
    bp.id,
    '2027-01-20',
    3

FROM brand_processes bp

JOIN brands b ON b.id = bp.brand_id
JOIN processes p ON p.id = bp.process_id

WHERE b.name = 'MegaFashion'
AND p.code = 'CS';


-- Wellness360 needs additional Sunday support.

INSERT INTO coverage_requirements (
    brand_process_id,
    day_of_week,
    min_staff
)
SELECT
    bp.id,
    0,
    3

FROM brand_processes bp

JOIN brands b ON b.id = bp.brand_id
JOIN processes p ON p.id = bp.process_id

WHERE b.name = 'Wellness360'
AND p.code = 'CS';

COMMIT;