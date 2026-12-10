import type { PreparedSchedulingContext } from "../types/matrix.types.js";
import type { SchedulingState } from "../types/state.types.js";
import type { ProposedAssignment } from "../types/result.types.js";
import type { ConstraintViolationDetail } from "../types/constraint.types.js";

export function evaluateDailyCapacity(
    prepared: PreparedSchedulingContext,
    state: SchedulingState,
    proposal: ProposedAssignment
): ConstraintViolationDetail[] {
    const employee =
        prepared.context.indexes.employeesById.get(proposal.employeeId);
    if (!employee) return [];
    const employeeDateKey = `${proposal.employeeId}:${proposal.date}`;
    const existing =
        state.assignedMinutesByEmployeeDate.get(employeeDateKey) ?? 0;
    const total = existing + proposal.assignedMinutes;
    if (!Number.isInteger(proposal.assignedMinutes) || proposal.assignedMinutes <= 0) {
        return [{
            code: "DAILY_CAPACITY_EXCEEDED",
            message: "Assigned minutes must be a positive integer",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: { assignedMinutes: proposal.assignedMinutes }
        }];
    }
    if (total > employee.dailyCapacityMinutes) {
        return [{
            code: "DAILY_CAPACITY_EXCEEDED",
            message: "Proposed assignment exceeds employee daily capacity",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: {
                existingMinutes: existing,
                proposedMinutes: proposal.assignedMinutes,
                totalMinutes: total,
                capacityMinutes: employee.dailyCapacityMinutes
            }
        }];
    }
    return [];
}
