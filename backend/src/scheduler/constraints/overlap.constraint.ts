import type { SchedulingState } from "../types/state.types.js";
import type { ProposedAssignment } from "../types/result.types.js";
import type { ConstraintViolationDetail } from "../types/constraint.types.js";
import {
    intervalsOverlap,
    validateAssignmentWindow
} from "../utils/time.utils.js";
import type { PreparedSchedulingContext } from "../types/matrix.types.js";

export function evaluateShiftOverlap(
    prepared: PreparedSchedulingContext,
    state: SchedulingState,
    proposal: ProposedAssignment
): ConstraintViolationDetail[] {
    const violations: ConstraintViolationDetail[] = [];
    if (!proposal.startTime || !proposal.endTime) {
        violations.push({
            code: "SHIFT_OVERLAP",
            message: "Assignment interval is missing",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: {}
        });
        return violations;
    }
    if (!validateAssignmentWindow(
        proposal.startTime,
        proposal.endTime,
        proposal.assignedMinutes
    )) {
        violations.push({
            code: "SHIFT_OVERLAP",
            message: "Assignment interval is invalid or duration does not match",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: { assignedMinutes: proposal.assignedMinutes }
        });
        return violations;
    }
    const intervals =
        state.occupiedIntervalsByEmployeeDate
            .get(`${proposal.employeeId}:${proposal.date}`) ?? [];
    for (const interval of intervals) {
        try {
            if (intervalsOverlap(
                proposal.startTime,
                proposal.endTime,
                interval.startTime,
                interval.endTime
            )) {
                violations.push({
                    code: "SHIFT_OVERLAP",
                    message: "Assignment interval overlaps an existing assignment",
                    employeeId: proposal.employeeId,
                    brandProcessId: proposal.brandProcessId,
                    date: proposal.date,
                    details: {
                        existingStart: interval.startTime,
                        existingEnd: interval.endTime,
                        proposedStart: proposal.startTime,
                        proposedEnd: proposal.endTime
                    }
                });
                break;
            }
        } catch {
            violations.push({
                code: "SHIFT_OVERLAP",
                message: "Existing assignment interval is invalid",
                employeeId: proposal.employeeId,
                brandProcessId: proposal.brandProcessId,
                date: proposal.date,
                details: {}
            });
            break;
        }
    }
    void prepared;
    return violations;
}
