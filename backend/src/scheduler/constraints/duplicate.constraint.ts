import type { SchedulingState } from "../types/state.types.js";
import type { ProposedAssignment } from "../types/result.types.js";
import type { ConstraintViolationDetail } from "../types/constraint.types.js";

export function evaluateDuplicateAssignment(
    state: SchedulingState,
    proposal: ProposedAssignment
): ConstraintViolationDetail[] {
    const key = `${proposal.employeeId}:${proposal.date}`;
    const assignments = state.assignmentsByEmployeeDate.get(key) ?? [];
    if (assignments.some(
        assignment => assignment.brandProcessId === proposal.brandProcessId
    )) {
        return [{
            code: "DUPLICATE_ASSIGNMENT",
            message: "Employee is already assigned to this brand-process on the date",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: {}
        }];
    }
    return [];
}
