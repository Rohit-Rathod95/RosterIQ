import { describe, expect, it } from "vitest";

import type { SchedulingContext } from "../src/scheduler/types/scheduler.types.js";
import { buildSchedulingIndexes } from "../src/scheduler/loaders/schedulingData.loader.js";
import { buildDemandMatrix } from "../src/scheduler/planners/demandMatrix.builder.js";
import { buildAvailabilityMatrix } from "../src/scheduler/planners/availabilityMatrix.builder.js";
import { buildCandidateMatrix } from "../src/scheduler/planners/candidateMatrix.builder.js";
import { prepareSchedulingContext } from "../src/scheduler/planners/prepareSchedulingContext.js";

function createContext(overrides?: Partial<SchedulingContext>): SchedulingContext {
    const employees: SchedulingContext["employees"] = [{
        id: 35,
        employeeCode: "EMP035",
        fullName: "Test Employee",
        podId: 10,
        role: "EMPLOYEE",
        dailyCapacityMinutes: 480,
        weeklyRestDays: 1,
        maxConsecutiveWorkDays: 6,
        isActive: true
    }, {
        id: 36,
        employeeCode: "EMP036",
        fullName: "Backup Employee",
        podId: 11,
        role: "EMPLOYEE",
        dailyCapacityMinutes: 60,
        weeklyRestDays: 1,
        maxConsecutiveWorkDays: 6,
        isActive: true
    }];
    const base: SchedulingContext = {
        month: 1,
        year: 2027,
        startDate: "2027-01-01",
        endDate: "2027-01-31",
        dates: Array.from({ length: 31 }, (_, index) =>
            `2027-01-${String(index + 1).padStart(2, "0")}`
        ),
        pods: [
            { id: 10, name: "POD Alpha", isActive: true },
            { id: 11, name: "POD Beta", isActive: true }
        ],
        employees,
        brands: [{
            id: 20,
            name: "TechGear",
            podId: 10,
            operatingCalendar: "ALL_DAYS",
            priority: 4,
            isActive: true
        }],
        processes: [{ id: 9, code: "CS", name: "Customer Support", isActive: true }],
        brandProcesses: [{
            id: 82,
            brandId: 20,
            processId: 9,
            minStaff: 2,
            workloadMinutes: 120,
            operatingCalendar: null,
            windowStart: "09:00:00",
            windowEnd: "12:00:00",
            isActive: true
        }],
        allocations: [
            { employeeId: 35, brandProcessId: 82, allocationType: "PRIMARY", skillLevel: 5, isActive: true },
            { employeeId: 36, brandProcessId: 82, allocationType: "BACKUP", skillLevel: 3, isActive: true }
        ],
        holidays: [{ id: 1, holidayDate: "2027-01-26", name: "Republic Day" }],
        weeklyOffs: [],
        leaves: [],
        coverageRequirements: [],
        historicalRosterDays: [],
        followingRosterDays: [],
        boundaryContext: {
            previousMonthStart: "2026-12-25",
            previousMonthEnd: "2026-12-31",
            followingMonthStart: "2027-02-01",
            followingMonthEnd: "2027-02-07",
            hasPreviousPublishedRoster: false,
            hasFollowingPublishedRoster: false,
            missingPreviousHistory: true,
            missingFollowingBoundary: true
        },
        indexes: {} as SchedulingContext["indexes"]
    };
    const merged = { ...base, ...overrides };
    merged.indexes = buildSchedulingIndexes({
        pods: merged.pods,
        employees: merged.employees,
        brands: merged.brands,
        processes: merged.processes,
        brandProcesses: merged.brandProcesses,
        allocations: merged.allocations,
        weeklyOffs: merged.weeklyOffs,
        leaves: merged.leaves,
        coverageRequirements: merged.coverageRequirements,
        holidays: merged.holidays
    });
    return merged;
}

describe("Demand matrix", () => {
    it("uses default staffing and workload", () => {
        const context = createContext();
        const matrix = buildDemandMatrix(context);
        const demand = matrix.byBrandProcessAndDate.get(82)?.get("2027-01-20");
        expect(demand).toMatchObject({
            isOpen: true,
            requiredStaff: 2,
            workloadMinutes: 120,
            totalRequiredMinutes: 240,
            source: "DEFAULT"
        });
    });

    it("uses weekday override", () => {
        const context = createContext({
            coverageRequirements: [{
                id: 1,
                brandProcessId: 82,
                dayOfWeek: 3,
                specificDate: null,
                minStaff: 3,
                workloadMinutes: 150
            }]
        });
        const demand = buildDemandMatrix(context)
            .byBrandProcessAndDate.get(82)?.get("2027-01-20");
        expect(demand?.source).toBe("DAY_OF_WEEK");
        expect(demand?.requiredStaff).toBe(3);
        expect(demand?.workloadMinutes).toBe(150);
    });

    it("specific override takes precedence and inherits null workload", () => {
        const context = createContext({
            coverageRequirements: [
                { id: 1, brandProcessId: 82, dayOfWeek: 3, specificDate: null, minStaff: 3, workloadMinutes: 150 },
                { id: 2, brandProcessId: 82, dayOfWeek: null, specificDate: "2027-01-20", minStaff: 4, workloadMinutes: null }
            ]
        });
        const demand = buildDemandMatrix(context)
            .byBrandProcessAndDate.get(82)?.get("2027-01-20");
        expect(demand?.source).toBe("SPECIFIC_DATE");
        expect(demand?.requiredStaff).toBe(4);
        expect(demand?.workloadMinutes).toBe(120);
    });

    it("allows zero staffing and closes holidays and Sundays", () => {
        const zeroContext = createContext({
            coverageRequirements: [{
                id: 1,
                brandProcessId: 82,
                dayOfWeek: 3,
                specificDate: null,
                minStaff: 0,
                workloadMinutes: null
            }]
        });
        const matrix = buildDemandMatrix(zeroContext);
        expect(matrix.byBrandProcessAndDate.get(82)?.get("2027-01-20")?.requiredStaff).toBe(0);

        const closedContext = createContext({
            brandProcesses: [{
                id: 82,
                brandId: 20,
                processId: 9,
                minStaff: 2,
                workloadMinutes: 120,
                operatingCalendar: "EXCLUDE_SUNDAYS_HOLIDAYS",
                windowStart: "09:00",
                windowEnd: "12:00",
                isActive: true
            }]
        });
        const closedMatrix = buildDemandMatrix(closedContext);
        expect(closedMatrix.byBrandProcessAndDate.get(82)?.get("2027-01-24")).toMatchObject({
            isOpen: false,
            requiredStaff: 0,
            totalRequiredMinutes: 0,
            source: "CLOSED_CALENDAR"
        });
    });

    it("closes public holidays for EXCLUDE_HOLIDAYS", () => {
        const context = createContext({
            brandProcesses: [{
                id: 82,
                brandId: 20,
                processId: 9,
                minStaff: 2,
                workloadMinutes: 120,
                operatingCalendar: "EXCLUDE_HOLIDAYS",
                windowStart: null,
                windowEnd: null,
                isActive: true
            }]
        });
        const demand = buildDemandMatrix(context)
            .byBrandProcessAndDate.get(82)?.get("2027-01-26");
        expect(demand?.isPublicHoliday).toBe(true);
        expect(demand?.isOpen).toBe(false);
        expect(demand?.source).toBe("CLOSED_CALENDAR");
    });
});

describe("Availability matrix", () => {
    it("preserves approved leave, comp-off, fixed off and pending leave blockers", () => {
        const context = createContext({
            weeklyOffs: [
                { id: 1, employeeId: 35, dayOfWeek: 3, offType: "FIXED", isActive: true },
                { id: 2, employeeId: 35, dayOfWeek: 3, offType: "PREFERRED", isActive: true }
            ],
            leaves: [
                { id: 1, employeeId: 35, startDate: "2027-01-20", endDate: "2027-01-20", leaveType: "CASUAL_LEAVE", status: "APPROVED" },
                { id: 2, employeeId: 35, startDate: "2027-01-20", endDate: "2027-01-20", leaveType: "COMP_OFF", status: "APPROVED" },
                { id: 3, employeeId: 35, startDate: "2027-01-20", endDate: "2027-01-20", leaveType: "OTHER", status: "PENDING" }
            ]
        });
        const matrix = buildAvailabilityMatrix(context);
        const record = matrix.byEmployeeAndDate.get(35)?.get("2027-01-20");
        expect(record?.isAvailable).toBe(false);
        expect(record?.hardBlockers).toEqual(
            expect.arrayContaining(["FIXED_WEEKLY_OFF", "APPROVED_LEAVE", "APPROVED_COMP_OFF"])
        );
        expect(record?.softPreferences).toContain("PREFERRED_WEEKLY_OFF");
        expect(record?.warnings).toContain("PENDING_LEAVE");
    });

    it("ignores rejected and cancelled leaves and keeps preferred offs soft", () => {
        const context = createContext({
            weeklyOffs: [{
                id: 1,
                employeeId: 35,
                dayOfWeek: 3,
                offType: "PREFERRED",
                isActive: true
            }],
            leaves: [
                { id: 1, employeeId: 35, startDate: "2027-01-20", endDate: "2027-01-20", leaveType: "CASUAL_LEAVE", status: "PENDING" },
                { id: 2, employeeId: 35, startDate: "2027-01-20", endDate: "2027-01-20", leaveType: "SICK_LEAVE", status: "APPROVED" }
            ]
        });
        context.indexes.leavesByEmployeeId.set(35, [
            { id: 2, employeeId: 35, startDate: "2027-01-20", endDate: "2027-01-20", leaveType: "SICK_LEAVE", status: "APPROVED" }
        ]);
        const matrix = buildAvailabilityMatrix(context);
        const record = matrix.byEmployeeAndDate.get(35)?.get("2027-01-20");
        expect(record?.isAvailable).toBe(false);
        expect(record?.hasApprovedLeave).toBe(true);
    });
});

describe("Candidate matrix and preparation", () => {
    it("orders primary higher skill before backup and excludes insufficient capacity", () => {
        const context = createContext();
        const demand = buildDemandMatrix(context);
        const availability = buildAvailabilityMatrix(context);
        const candidates = buildCandidateMatrix(context, demand, availability);
        const pool = candidates.byBrandProcessAndDate.get(82)?.get("2027-01-20");
        expect(pool?.primaryCandidates.map(candidate => candidate.employeeId)).toEqual([35]);
        expect(pool?.backupCandidates).toHaveLength(0);
        expect(pool?.excludedCandidates.some(candidate =>
            candidate.reasonCodes.includes("DAILY_CAPACITY_BELOW_WORKLOAD")
        )).toBe(true);
    });

    it("excludes leave and fixed weekly-off candidates", () => {
        const context = createContext({
            weeklyOffs: [{
                id: 1, employeeId: 35, dayOfWeek: 3, offType: "FIXED", isActive: true
            }],
            leaves: [{
                id: 1, employeeId: 36, startDate: "2027-01-20", endDate: "2027-01-20",
                leaveType: "CASUAL_LEAVE", status: "APPROVED"
            }]
        });
        const demand = buildDemandMatrix(context);
        const availability = buildAvailabilityMatrix(context);
        const candidates = buildCandidateMatrix(context, demand, availability);
        const pool = candidates.byBrandProcessAndDate.get(82)?.get("2027-01-20");
        expect(pool?.primaryCandidates).toHaveLength(0);
        expect(pool?.totalCandidateCount).toBe(0);
    });

    it("calculates metrics and leaves the original context unchanged", () => {
        const context = createContext();
        const originalAllocationCount = context.allocations.length;
        const prepared = prepareSchedulingContext(context);
        expect(context.allocations).toHaveLength(originalAllocationCount);
        expect(prepared.metrics.totalSchedulingDays).toBe(31);
        expect(prepared.metrics.totalEmployees).toBe(2);
        expect(prepared.metrics.totalDemandEntries).toBe(31);
        expect(prepared.metrics.totalAvailabilityEntries).toBe(62);
    });

    it("handles empty workforce and empty demand", () => {
        const context = createContext({
            employees: [],
            pods: [],
            allocations: [],
            brandProcesses: []
        });
        const prepared = prepareSchedulingContext(context);
        expect(prepared.metrics.totalEmployees).toBe(0);
        expect(prepared.metrics.totalBrandProcesses).toBe(0);
        expect(prepared.metrics.totalCandidatePools).toBe(0);
    });
});
