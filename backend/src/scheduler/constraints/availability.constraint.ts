import type { PreparedSchedulingContext } from "../types/matrix.types.js";
import type { ProposedAssignment } from "../types/result.types.js";
import type { ConstraintViolationDetail } from "../types/constraint.types.js";
import type { SchedulingState } from "../types/state.types.js";

export function evaluateAvailability(
    prepared: PreparedSchedulingContext,
    state: SchedulingState,
    proposal: ProposedAssignment
): {
    hardViolations: ConstraintViolationDetail[];
    softViolations: ConstraintViolationDetail[];
    warnings: ConstraintViolationDetail[];
} {
    const hardViolations: ConstraintViolationDetail[] = [];
    const softViolations: ConstraintViolationDetail[] = [];
    const warnings: ConstraintViolationDetail[] = [];
    const availability =
        prepared.availabilityMatrix.byEmployeeAndDate
            .get(proposal.employeeId)?.get(proposal.date);
    if (!availability) {
        warnings.push({
            code: "PENDING_LEAVE_WARNING",
            message: "Date-level availability information is unavailable",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: { availabilityMissing: true }
        });
        return { hardViolations, softViolations, warnings };
    }
    for (const blocker of availability.hardBlockers) {
        hardViolations.push({
            code: blocker,
            message: `Employee is blocked by ${blocker}`,
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: { blocker }
        });
    }
    if (state.plannedRestDaysByEmployee.get(proposal.employeeId)?.has(proposal.date)) {
        hardViolations.push({
            code: "FIXED_WEEKLY_OFF",
            message: "Employee has a planned mandatory rest day",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: { plannedMandatoryRest: true }
        });
    }
    if (availability.hasPreferredWeeklyOff) {
        softViolations.push({
            code: "PREFERRED_WEEKLY_OFF",
            message: "Assignment conflicts with a preferred weekly off",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: {}
        });
    }
    if (availability.hasPendingLeave) {
        warnings.push({
            code: "PENDING_LEAVE_WARNING",
            message: "Employee has pending leave on this date",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: {}
        });
    }
    return { hardViolations, softViolations, warnings };
}
