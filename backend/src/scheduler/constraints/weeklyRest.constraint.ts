import type { PreparedSchedulingContext } from "../types/matrix.types.js";
import type { SchedulingState } from "../types/state.types.js";
import type { ProposedAssignment } from "../types/result.types.js";
import type { ConstraintViolationDetail } from "../types/constraint.types.js";
import { addDays, isDateWithinRange } from "../../utils/date.js";

export function evaluateMandatoryWeeklyRest(
    prepared: PreparedSchedulingContext,
    state: SchedulingState,
    proposal: ProposedAssignment
): { violations: ConstraintViolationDetail[]; warnings: ConstraintViolationDetail[] } {
    const violations: ConstraintViolationDetail[] = [];
    const warnings: ConstraintViolationDetail[] = [];
    const employee =
        prepared.context.indexes.employeesById.get(proposal.employeeId);
    if (!employee) return { violations, warnings };

    if (state.plannedRestDaysByEmployee
        .get(proposal.employeeId)?.has(proposal.date)) {
        violations.push({
            code: "WEEKLY_REST_VIOLATION",
            message: "Assignment is on a planned mandatory rest day",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: { plannedMandatoryRest: true }
        });
        return { violations, warnings };
    }

    const confirmedRest = new Set<string>();
    for (const off of
        prepared.context.indexes.weeklyOffsByEmployeeId.get(proposal.employeeId) ?? []) {
        if (!off.isActive || off.offType !== "FIXED") continue;
        for (const date of prepared.context.dates) {
            if (new Date(`${date}T00:00:00Z`).getUTCDay() === off.dayOfWeek) {
                confirmedRest.add(date);
            }
        }
    }
    for (const leave of
        prepared.context.indexes.leavesByEmployeeId.get(proposal.employeeId) ?? []) {
        if (leave.status !== "APPROVED") continue;
        let date = leave.startDate;
        while (date <= leave.endDate) {
            if (isDateWithinRange(
                date,
                prepared.context.startDate,
                prepared.context.endDate
            )) confirmedRest.add(date);
            date = addDays(date, 1);
        }
    }
    for (const restDate of
        state.plannedRestDaysByEmployee.get(proposal.employeeId) ?? []) {
        confirmedRest.add(restDate);
    }

    const windowStart = addDays(proposal.date, -6);
    const windowEnd = proposal.date;
    let restCount = 0;
    let date = windowStart;
    while (date <= windowEnd) {
        if (confirmedRest.has(date) && date !== proposal.date) restCount++;
        date = addDays(date, 1);
    }
    if (restCount < employee.weeklyRestDays) {
        const possibleRestDays = confirmedRest.size > 0;
        if (!possibleRestDays) {
            // A future implementation can still plan rest; do not mark already impossible.
            warnings.push({
                code: "WEEKLY_REST_VIOLATION",
                message: "Rolling rest window has no confirmed rest day yet",
                employeeId: proposal.employeeId,
                brandProcessId: proposal.brandProcessId,
                date: proposal.date,
                details: {
                    requiredRestDays: employee.weeklyRestDays,
                    confirmedRestDays: restCount
                }
            });
        }
    }

    if (prepared.context.boundaryContext.missingPreviousHistory
        || prepared.context.boundaryContext.missingFollowingBoundary) {
        warnings.push({
            code: "WEEKLY_REST_VIOLATION",
            message: "Rolling rest result is uncertain due to missing boundary history",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: { boundaryUnknown: true }
        });
    }
    return { violations, warnings };
}
