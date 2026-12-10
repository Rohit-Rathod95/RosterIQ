import { describe, expect, it } from "vitest";

import type { SchedulingContext } from "../src/scheduler/types/scheduler.types.js";
import { buildSchedulingIndexes } from "../src/scheduler/loaders/schedulingData.loader.js";
import { prepareSchedulingContext } from "../src/scheduler/planners/prepareSchedulingContext.js";
import { generateGreedyRoster } from "../src/scheduler/engines/greedy.engine.js";
import { DEFAULT_GREEDY_CONFIG } from "../src/scheduler/scoring/scoring.config.js";
import { validateGreedyConfig } from "../src/scheduler/scoring/scoring.config.js";
import { scoreEmployeeCandidate } from "../src/scheduler/scoring/employeeScore.js";
import {
    createSchedulingState,
    addAssignment
} from "../src/scheduler/state/schedulingState.js";
import { evaluateProcessPriority, compareProcessPriority } from "../src/scheduler/scoring/processPriority.js";

function fixture(options?: {
    employees?: SchedulingContext["employees"];
    leaves?: SchedulingContext["leaves"];
    weeklyOffs?: SchedulingContext["weeklyOffs"];
}): SchedulingContext {
    const employees = options?.employees ?? [{
        id: 35,
        employeeCode: "EMP035",
        fullName: "Primary Employee",
        podId: 10,
        role: "EMPLOYEE",
        dailyCapacityMinutes: 480,
        weeklyRestDays: 1,
        maxConsecutiveWorkDays: 6,
        isActive: true
    }];
    const context: SchedulingContext = {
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
            priority: 5,
            isActive: true
        }],
        processes: [{
            id: 9,
            code: "CS",
            name: "Customer Support",
            isActive: true
        }],
        brandProcesses: [{
            id: 82,
            brandId: 20,
            processId: 9,
            minStaff: 1,
            workloadMinutes: 120,
            operatingCalendar: null,
            windowStart: "09:00:00",
            windowEnd: "12:00:00",
            isActive: true
        }],
        allocations: employees.map(employee => ({
            employeeId: employee.id,
            brandProcessId: 82,
            allocationType: employee.id === 35 ? "PRIMARY" : "BACKUP",
            skillLevel: employee.id === 35 ? 5 : 3,
            isActive: true
        })),
        holidays: [],
        weeklyOffs: options?.weeklyOffs ?? [],
        leaves: options?.leaves ?? [],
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
    context.indexes = buildSchedulingIndexes({
        pods: context.pods,
        employees: context.employees,
        brands: context.brands,
        processes: context.processes,
        brandProcesses: context.brandProcesses,
        allocations: context.allocations,
        weeklyOffs: context.weeklyOffs,
        leaves: context.leaves,
        coverageRequirements: context.coverageRequirements,
        holidays: context.holidays
    });
    return context;
}

describe("Greedy employee scoring", () => {
    it("gives primary employees a larger primary factor", () => {
        const context = fixture();
        const prepared = prepareSchedulingContext(context);
        const state = createSchedulingState();
        const primary = scoreEmployeeCandidate(
            prepared,
            state,
            DEFAULT_GREEDY_CONFIG,
            35,
            82,
            "2027-01-20",
            "PRIMARY",
            5
        );
        const backup = scoreEmployeeCandidate(
            prepared,
            state,
            DEFAULT_GREEDY_CONFIG,
            35,
            82,
            "2027-01-20",
            "BACKUP",
            5
        );
        expect(primary.primaryAllocationContribution)
            .toBeGreaterThan(backup.primaryAllocationContribution);
        expect(primary.finalScore).toBeGreaterThanOrEqual(0);
        expect(primary.finalScore).toBeLessThanOrEqual(100);
    });

    it("validates invalid scoring configuration", () => {
        expect(() => validateGreedyConfig({
            ...DEFAULT_GREEDY_CONFIG,
            primaryAllocationWeight: -1
        })).toThrow();
    });
});

describe("Greedy process prioritisation", () => {
    it("orders lower candidate slack first and deterministically", () => {
        const context = fixture();
        const prepared = prepareSchedulingContext(context);
        const state = createSchedulingState();
        const first = evaluateProcessPriority(
            prepared,
            state,
            82,
            "2027-01-20",
            0
        );
        const second = evaluateProcessPriority(
            prepared,
            state,
            82,
            "2027-01-21",
            2
        );
        expect(compareProcessPriority(first, second)).toBeLessThan(0);
    });
});

describe("Greedy scheduling engine", () => {
    it("fills a single employee and process demand", () => {
        const context = fixture();
        const prepared = prepareSchedulingContext(context);
        const result = generateGreedyRoster(prepared);
        expect(result.assignments.length).toBeGreaterThan(0);
        expect(result.metrics.filledStaffingSlots)
            .toBeLessThanOrEqual(result.metrics.totalRequiredStaffingSlots);
        expect(result.metrics.filledStaffingSlots
            + result.metrics.unfilledStaffingSlots)
            .toBe(result.metrics.totalRequiredStaffingSlots);
    });

    it("uses an active backup when primary is unavailable", () => {
        const context = fixture({
            employees: [
                {
                    id: 35,
                    employeeCode: "EMP035",
                    fullName: "Primary",
                    podId: 10,
                    role: "EMPLOYEE",
                    dailyCapacityMinutes: 480,
                    weeklyRestDays: 1,
                    maxConsecutiveWorkDays: 6,
                    isActive: true
                },
                {
                    id: 36,
                    employeeCode: "EMP036",
                    fullName: "Backup",
                    podId: 11,
                    role: "EMPLOYEE",
                    dailyCapacityMinutes: 480,
                    weeklyRestDays: 1,
                    maxConsecutiveWorkDays: 6,
                    isActive: true
                }
            ],
            leaves: [{
                id: 1,
                employeeId: 35,
                startDate: "2027-01-20",
                endDate: "2027-01-20",
                leaveType: "CASUAL_LEAVE",
                status: "APPROVED"
            }]
        });
        const prepared = prepareSchedulingContext(context);
        const result = generateGreedyRoster(prepared);
        const assignment =
            result.assignments.find(item =>
                item.date === "2027-01-20"
                && item.brandProcessId === 82
            );
        expect(assignment?.employeeId).toBe(36);
    });

    it("records shortages and returns deterministic results", () => {
        const context = fixture({ employees: [] });
        const prepared = prepareSchedulingContext(context);
        const first = generateGreedyRoster(prepared);
        const second = generateGreedyRoster(prepared);
        expect(first.assignments).toEqual(second.assignments);
        expect(first.metrics.filledStaffingSlots
            + first.metrics.unfilledStaffingSlots)
            .toBe(first.metrics.totalRequiredStaffingSlots);
        expect(first.unfilledDemands?.length).toBeGreaterThan(0);
    });

    it("does not mutate the original prepared context", () => {
        const context = fixture();
        const prepared = prepareSchedulingContext(context);
        const allocationCount = context.allocations.length;
        generateGreedyRoster(prepared);
        expect(context.allocations).toHaveLength(allocationCount);
    });
});
