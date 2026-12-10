import { AppError } from "../utils/AppError.js";
import { transaction } from "../utils/database.js";
import * as leaveRepository from "../repositories/leave.repository.js";
import type { CreateLeaveInput, EmployeeLeave, LeaveImpactSummary, LeaveListFilters, UpdateLeaveInput } from "../types/leave.types.js";

function ensure<T>(value: T | null): T { if (!value) throw new AppError("Leave not found", 404); return value; }

export async function listLeaves(filters: LeaveListFilters) {
    const [leaves, total] = await Promise.all([
        leaveRepository.findAllLeaves(filters),
        leaveRepository.countLeaves(filters)
    ]);
    return { leaves, pagination: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } };
}
export async function getLeave(id: number): Promise<EmployeeLeave> {
    return ensure(await leaveRepository.findLeaveById(id));
}
export async function createLeave(input: CreateLeaveInput): Promise<EmployeeLeave> {
    return transaction(async client => {
        const employee = await leaveRepository.lockEmployeeAndLeave(input.employeeId, client);
        if (!employee) throw new AppError("Employee not found", 404);
        if (!employee.isActive) throw new AppError("Employee is inactive", 409);
        if (await leaveRepository.findOverlappingLeave(input.employeeId, input.startDate, input.endDate, undefined, client)) {
            throw new AppError("Overlapping PENDING or APPROVED leave already exists", 409);
        }
        return ensure(await leaveRepository.createLeave(input, client));
    });
}
export async function updateLeave(id: number, input: UpdateLeaveInput): Promise<EmployeeLeave> {
    return transaction(async client => {
        const existing = await leaveRepository.lockLeave(id, client);
        if (!existing) throw new AppError("Leave not found", 404);
        if (existing.status !== "PENDING") throw new AppError("Only PENDING leave requests can be edited", 409);
        const startDate = input.startDate ?? existing.startDate;
        const endDate = input.endDate ?? existing.endDate;
        if (endDate < startDate) throw new AppError("endDate must be on or after startDate", 400);
        if (await leaveRepository.findOverlappingLeave(existing.employeeId, startDate, endDate, id, client)) {
            throw new AppError("Updated leave overlaps another PENDING or APPROVED leave", 409);
        }
        return ensure(await leaveRepository.updateLeave(id, input, client));
    });
}
export async function approveLeave(id: number, approvedBy: number | undefined): Promise<{ leave: EmployeeLeave; impact: LeaveImpactSummary }> {
    return transaction(async client => {
        const existing = await leaveRepository.lockLeave(id, client);
        if (!existing) throw new AppError("Leave not found", 404);
        if (existing.status !== "PENDING") throw new AppError("Only PENDING leave requests can be approved", 409);
        if (approvedBy !== undefined) {
            const approver = await client.query<{ id: number }>(`
                SELECT id FROM rosteriq.employees WHERE id = $1 AND is_active = TRUE
            `, [approvedBy]);
            if (!approver.rows[0]) throw new AppError("Development approver actor is invalid or inactive", 409);
        }
        if (await leaveRepository.findOverlappingLeave(existing.employeeId, existing.startDate, existing.endDate, id, client)) {
            throw new AppError("Approved leaves cannot overlap another approved or pending leave", 409);
        }
        const leave = ensure(await leaveRepository.setLeaveStatus(id, "APPROVED", approvedBy, client));
        const assignments = await leaveRepository.findAffectedPublishedAssignments(
            existing.employeeId, existing.startDate, existing.endDate, client
        );
        const rosterMap = new Map<number, { revision: number; dates: Set<string> }>();
        let conflictCount = 0;
        for (const assignment of assignments) {
            conflictCount += await leaveRepository.createLeaveConflictIfMissing(
                assignment.rosterId,
                existing.employeeId,
                assignment.brandProcessId,
                assignment.assignmentDate,
                id,
                client
            );
            if (!rosterMap.has(assignment.rosterId)) {
                rosterMap.set(assignment.rosterId, { revision: assignment.revision, dates: new Set() });
            }
            rosterMap.get(assignment.rosterId)?.dates.add(assignment.assignmentDate);
        }
        const rosters: LeaveImpactSummary["rosters"] = [];
        for (const [rosterId, value] of rosterMap) {
            const revision = await leaveRepository.incrementRosterRevision(rosterId, client);
            rosters.push({ rosterId, revision, affectedDates: [...value.dates].sort() });
        }
        if (assignments.length > 0) {
            await client.query(`
                INSERT INTO rosteriq.notification_events
                    (roster_id, event_type, payload, idempotency_key, status)
                SELECT roster_id,
                       'leave.approved',
                       $2::jsonb,
                       $3,
                       'PENDING'
                FROM (SELECT DISTINCT roster_id FROM unnest($1::int[]) AS roster_id) r
                ON CONFLICT (idempotency_key) DO NOTHING
            `, [
                rosters.map(item => item.rosterId),
                JSON.stringify({ leaveId: id, employeeId: existing.employeeId }),
                `leave-approved-${id}-${existing.employeeId}`
            ]);
        }
        return {
            leave,
            impact: {
                leaveId: id,
                status: "APPROVED",
                affectedRosterCount: rosters.length,
                affectedAssignmentCount: assignments.length,
                conflictCount,
                rosters
            }
        };
    });
}
export async function rejectLeave(id: number): Promise<EmployeeLeave> {
    return transaction(async client => {
        const existing = await leaveRepository.lockLeave(id, client);
        if (!existing) throw new AppError("Leave not found", 404);
        if (existing.status !== "PENDING") throw new AppError("Only PENDING leave requests can be rejected", 409);
        return ensure(await leaveRepository.setLeaveStatus(id, "REJECTED", undefined, client));
    });
}
export async function cancelLeave(id: number): Promise<{ leave: EmployeeLeave; impact: LeaveImpactSummary }> {
    return transaction(async client => {
        const existing = await leaveRepository.lockLeave(id, client);
        if (!existing) throw new AppError("Leave not found", 404);
        if (!["PENDING", "APPROVED"].includes(existing.status)) {
            throw new AppError("Only PENDING or APPROVED leave requests can be cancelled", 409);
        }
        const leave = ensure(await leaveRepository.setLeaveStatus(id, "CANCELLED", undefined, client));
        const assignments = existing.status === "APPROVED"
            ? await leaveRepository.findAffectedPublishedAssignments(existing.employeeId, existing.startDate, existing.endDate, client)
            : [];
        return {
            leave,
            impact: {
                leaveId: id,
                status: "CANCELLED",
                affectedRosterCount: new Set(assignments.map(item => item.rosterId)).size,
                affectedAssignmentCount: assignments.length,
                conflictCount: 0,
                rosters: [...new Set(assignments.map(item => item.rosterId))].map(rosterId => ({
                    rosterId, revision: 0, affectedDates: []
                }))
            }
        };
    });
}
