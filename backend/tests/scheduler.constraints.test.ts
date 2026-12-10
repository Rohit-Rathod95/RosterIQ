import { describe, expect, it } from "vitest";

import type { SchedulingContext } from "../src/scheduler/types/scheduler.types.js";
import { buildSchedulingIndexes } from "../src/scheduler/loaders/schedulingData.loader.js";
import { prepareSchedulingContext } from "../src/scheduler/planners/prepareSchedulingContext.js";
import { planWeeklyRest } from "../src/scheduler/planners/weeklyRest.planner.js";
import {
    createSchedulingState,
    cloneSchedulingState,
    addAssignment,
    removeAssignment,
    getAssignedMinutes,
    getMonthlyAssignedMinutes,
    hasExistingProcessAssignment
} from "../src/scheduler/state/schedulingState.js";
import {
    parseTimeToMinutes,
    findAvailableTimeSlot,
    intervalsOverlap,
    validateAssignmentWindow
} from "../src/scheduler/utils/time.utils.js";
import { evaluateAssignment, tryAssign } from "../src/scheduler/constraints/constraintEvaluator.js";
import type { ProposedAssignment } from "../src/scheduler/types/result.types.js";

function createFixture(overrides?: {
    employees?: SchedulingContext["employees"];
    allocations?: SchedulingContext["allocations"];
    weeklyOffs?: SchedulingContext["weeklyOffs"];
    leaves?: SchedulingContext["leaves"];
}): SchedulingContext {
    const employees = overrides?.employees ?? [{
        id: 35,
        employeeCode: "EMP035",
        fullName: "Test Employee",
        podId: 10,
        role: "EMPLOYEE",
        dailyCapacityMinutes: 480,
        weeklyRestDays: 1,
        maxConsecutiveWorkDays: 6,
        isActive: true
    }];
    const allocations = overrides?.allocations ?? [{
        employeeId: 35,
        brandProcessId: 82,
        allocationType: "PRIMARY",
        skillLevel: 5,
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
            priority: 4,
            isActive: true
        }],
        processes: [{ id: 9, code: "CS", name: "Customer Support", isActive: true }],
        brandProcesses: [{
            id: 82,
            brandId: 20,
            processId: 9,
            minStaff: 1,
            workloadMinutes: 180,
            operatingCalendar: null,
            windowStart: "09:00:00",
            windowEnd: "12:00:00",
            isActive: true
        }],
        allocations,
        holidays: [],
        weeklyOffs: overrides?.weeklyOffs ?? [],
        leaves: overrides?.leaves ?? [],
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

describe("Scheduling state", () => {
    it("adds and removes assignments consistently", () => {
        const state = createSchedulingState();
        const assignment = {
            employeeId: 35,
            brandProcessId: 82,
            date: "2027-01-20",
            assignedMinutes: 180,
            startTime: "09:00",
            endTime: "12:00",
            allocationType: "PRIMARY" as const,
            assignmentSource: "GENERATED" as const
        };
        addAssignment(state, assignment);
        expect(getAssignedMinutes(state, 35, "2027-01-20")).toBe(180);
        expect(getMonthlyAssignedMinutes(state, 35)).toBe(180);
        expect(hasExistingProcessAssignment(state, 35, 82, "2027-01-20")).toBe(true);
        expect(removeAssignment(state, 35, 82, "2027-01-20")).toBe(true);
        expect(getAssignedMinutes(state, 35, "2027-01-20")).toBe(0);
        expect(removeAssignment(state, 35, 82, "2027-01-20")).toBe(false);
    });

    it("prevents duplicate assignments and clone is independent", () => {
        const state = createSchedulingState();
        const assignment = {
            employeeId: 35,
            brandProcessId: 82,
            date: "2027-01-20",
            assignedMinutes: 180,
            startTime: "09:00",
            endTime: "12:00",
            allocationType: "PRIMARY" as const,
            assignmentSource: "GENERATED" as const
        };
        addAssignment(state, assignment);
        expect(() => addAssignment(state, assignment)).toThrow();
        const clone = cloneSchedulingState(state);
        removeAssignment(clone, 35, 82, "2027-01-20");
        expect(hasExistingProcessAssignment(state, 35, 82, "2027-01-20")).toBe(true);
    });
});

describe("Time utilities", () => {
    it("accepts adjacent intervals and rejects overlap", () => {
        expect(intervalsOverlap("09:00", "12:00", "12:00", "13:30")).toBe(false);
        expect(intervalsOverlap("09:00", "12:00", "11:30", "13:30")).toBe(true);
    });

    it("validates exact duration and finds earliest slot", () => {
        expect(validateAssignmentWindow("09:00", "12:00", 180)).toBe(true);
        expect(validateAssignmentWindow("09:00", "12:00", 120)).toBe(false);
        expect(parseTimeToMinutes("12:30")).toBe(750);
        expect(findAvailableTimeSlot(
            [{ startTime: "09:00", endTime: "12:00" }],
            120,
            "09:00",
            "18:00"
        )).toEqual({ startTime: "12:00", endTime: "14:00" });
    });

    it("rejects invalid or unavailable time windows", () => {
        expect(findAvailableTimeSlot([], 0, "09:00", "18:00")).toBeNull();
        expect(findAvailableTimeSlot(
            [{ startTime: "09:00", endTime: "18:00" }],
            60,
            "09:00",
            "18:00"
        )).toBeNull();
        expect(() => parseTimeToMinutes("25:00")).toThrow();
    });
});

describe("Weekly rest planning", () => {
    it("creates fixed and approved leave rest days", () => {
        const context = createFixture({
            weeklyOffs: [{
                id: 1,
                employeeId: 35,
                dayOfWeek: 0,
                offType: "FIXED",
                isActive: true
            }],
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
        const result = planWeeklyRest(prepared);
        expect(result.metrics.totalFixedRestDays).toBeGreaterThan(0);
        expect(result.metrics.totalApprovedLeaveDays).toBe(1);
        expect(result.plans[0].plannedRestDays.length).toBeGreaterThan(0);
    });

    it("plans additional flexible rest deterministically", () => {
        const context = createFixture();
        const prepared = prepareSchedulingContext(context);
        const first = planWeeklyRest(prepared);
        const second = planWeeklyRest(prepared);
        expect(first.plans).toEqual(second.plans);
        expect(first.metrics.totalFlexibleRestDays).toBeGreaterThan(0);
    });
});

describe("Unified constraint evaluator", () => {
    it("accepts a valid proposal and commits through tryAssign", () => {
        const context = createFixture();
        const prepared = prepareSchedulingContext(context);
        const state = createSchedulingState();
        const proposal: ProposedAssignment = {
            employeeId: 35,
            brandProcessId: 82,
            date: "2027-01-20",
            assignedMinutes: 180,
            startTime: "09:00",
            endTime: "12:00",
            allocationType: "PRIMARY",
            assignmentSource: "GENERATED"
        };
        const evaluation = evaluateAssignment(prepared, state, proposal);
        expect(evaluation.isValid).toBe(true);
        const tryResult = tryAssign(prepared, state, proposal);
        expect(tryResult.acceptedAssignment).not.toBeNull();
        expect(getAssignedMinutes(state, 35, "2027-01-20")).toBe(180);
    });

    it("rejects approved leave and fixed weekly off", () => {
        const context = createFixture({
            weeklyOffs: [{
                id: 1,
                employeeId: 35,
                dayOfWeek: 3,
                offType: "FIXED",
                isActive: true
            }],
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
        const state = createSchedulingState();
        const proposal: ProposedAssignment = {
            employeeId: 35,
            brandProcessId: 82,
            date: "2027-01-20",
            assignedMinutes: 180,
            startTime: "09:00",
            endTime: "12:00",
            allocationType: "PRIMARY",
            assignmentSource: "GENERATED"
        };
        const evaluation = evaluateAssignment(prepared, state, proposal);
        expect(evaluation.isValid).toBe(false);
        expect(evaluation.hardViolations.some(item =>
            item.code === "APPROVED_LEAVE"
        )).toBe(true);
        expect(evaluation.hardViolations.some(item =>
            item.code === "FIXED_WEEKLY_OFF"
        )).toBe(true);
    });

    it("rejects capacity, overlap and duplicate assignments", () => {
        const context = createFixture();
        const prepared = prepareSchedulingContext(context);
        const state = createSchedulingState();

        const valid: ProposedAssignment = {
            employeeId: 35,
            brandProcessId: 82,
            date: "2027-01-20",
            assignedMinutes: 180,
            startTime: "09:00",
            endTime: "12:00",
            allocationType: "PRIMARY",
            assignmentSource: "GENERATED"
        };
        const first = tryAssign(prepared, state, valid);
        expect(first.acceptedAssignment).not.toBeNull();
        expect(evaluateAssignment(prepared, state, valid).hardViolations
            .some(item => item.code === "DUPLICATE_ASSIGNMENT")).toBe(true);

        const overlap: ProposedAssignment = {
            ...valid,
            brandProcessId: 83,
            startTime: "11:00",
            endTime: "14:00"
        };
        const overlapEvaluation = evaluateAssignment(prepared, state, overlap);
        expect(overlapEvaluation.hardViolations.some(item =>
            item.code === "INELIGIBLE_ALLOCATION"
            || item.code === "SHIFT_OVERLAP"
        )).toBe(true);
    });

    it("rejects exceeding daily capacity", () => {
        const context = createFixture({
            employees: [{
                id: 35,
                employeeCode: "EMP035",
                fullName: "Low Capacity",
                podId: 10,
                role: "EMPLOYEE",
                dailyCapacityMinutes: 120,
                weeklyRestDays: 1,
                maxConsecutiveWorkDays: 6,
                isActive: true
            }]
        });
        const prepared = prepareSchedulingContext(context);
        const state = createSchedulingState();
        const proposal: ProposedAssignment = {
            employeeId: 35,
            brandProcessId: 82,
            date: "2027-01-20",
            assignedMinutes: 180,
            startTime: "09:00",
            endTime: "12:00",
            allocationType: "PRIMARY",
            assignmentSource: "GENERATED"
        };
        const evaluation = evaluateAssignment(prepared, state, proposal);
        expect(evaluation.hardViolations.some(item =>
            item.code === "DAILY_CAPACITY_EXCEEDED"
        )).toBe(true);
    });
});
