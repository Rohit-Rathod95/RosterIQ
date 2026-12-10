import type { PreparedSchedulingContext } from "../types/matrix.types.js";
import type { SchedulingState } from "../types/state.types.js";
import type { ProposedAssignment } from "../types/result.types.js";
import type { ConstraintViolationDetail } from "../types/constraint.types.js";
import { addDays } from "../../utils/date.js";

export function evaluateConsecutiveDays(
    prepared: PreparedSchedulingContext,
    state: SchedulingState,
    proposal: ProposedAssignment
): { violations: ConstraintViolationDetail[]; warnings: ConstraintViolationDetail[] } {
    const employee =
        prepared.context.indexes.employeesById.get(proposal.employeeId);
    if (!employee) return { violations: [], warnings: [] };
    const working = new Set<string>();
    for (const historical of prepared.context.historicalRosterDays) {
        if (historical.employeeId === proposal.employeeId
            && (historical.dayStatus === "WORKING"
                || historical.assignmentCount > 0)) {
            working.add(historical.date);
        }
    }
    for (const following of prepared.context.followingRosterDays) {
        if (following.employeeId === proposal.employeeId
            && (following.dayStatus === "WORKING"
                || following.assignmentCount > 0)) {
            working.add(following.date);
        }
    }
    for (const date of
        state.workingDaysByEmployee.get(proposal.employeeId) ?? []) {
        working.add(date);
    }
    working.add(proposal.date);

    let longest = 0;
    let current = 0;
    const lower = prepared.context.boundaryContext.previousMonthStart;
    const upper = prepared.context.boundaryContext.followingMonthEnd;
    let date = lower;
    while (date <= upper) {
        if (working.has(date)) {
            current++;
            longest = Math.max(longest, current);
        } else {
            current = 0;
        }
        date = addDays(date, 1);
    }

    const violations: ConstraintViolationDetail[] = [];
    const warnings: ConstraintViolationDetail[] = [];
    if (longest > employee.maxConsecutiveWorkDays) {
        violations.push({
            code: "MAX_CONSECUTIVE_WORK_DAYS",
            message: "Assignment creates an excessive consecutive working-day sequence",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: {
                longestSequence: longest,
                maximum: employee.maxConsecutiveWorkDays
            }
        });
    }
    if (prepared.context.boundaryContext.missingPreviousHistory
        || prepared.context.boundaryContext.missingFollowingBoundary) {
        warnings.push({
            code: "MAX_CONSECUTIVE_WORK_DAYS",
            message: "Consecutive working-day result is uncertain due to missing boundary history",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: { boundaryUnknown: true }
        });
    }
    return { violations, warnings };
}
