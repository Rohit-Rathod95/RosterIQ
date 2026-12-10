import type { PreparedSchedulingContext } from "../types/matrix.types.js";
import type { SchedulingState } from "../types/state.types.js";
import type { ProposedAssignment } from "../types/result.types.js";
import type {
    ConstraintViolationDetail,
    DetailedConstraintEvaluationResult
} from "../types/constraint.types.js";
import { evaluateEligibility } from "./eligibility.constraint.js";
import { evaluateAvailability } from "./availability.constraint.js";
import { evaluateDailyCapacity } from "./capacity.constraint.js";
import { evaluateShiftOverlap } from "./overlap.constraint.js";
import { evaluateMandatoryWeeklyRest } from "./weeklyRest.constraint.js";
import { evaluateConsecutiveDays } from "./consecutiveDays.constraint.js";
import { evaluateDuplicateAssignment } from "./duplicate.constraint.js";
import { findAvailableTimeSlot, validateAssignmentWindow } from "../utils/time.utils.js";
import { parseTimeToMinutes } from "../utils/time.utils.js";
import { addAssignment } from "../state/schedulingState.js";

export function evaluateAssignment(
    prepared: PreparedSchedulingContext,
    state: SchedulingState,
    proposedAssignment: ProposedAssignment
): DetailedConstraintEvaluationResult {
    const hardViolations: ConstraintViolationDetail[] = [];
    const softViolations: ConstraintViolationDetail[] = [];
    const warnings: ConstraintViolationDetail[] = [];

    const employee =
        prepared.context.indexes.employeesById.get(proposedAssignment.employeeId);
    const demand =
        prepared.demandMatrix.byBrandProcessAndDate
            .get(proposedAssignment.brandProcessId)
            ?.get(proposedAssignment.date);

    if (!prepared.context.dates.includes(proposedAssignment.date)) {
        hardViolations.push({
            code: "CLOSED_PROCESS",
            message: "Assignment date is outside the scheduling month",
            employeeId: proposedAssignment.employeeId,
            brandProcessId: proposedAssignment.brandProcessId,
            date: proposedAssignment.date,
            details: {}
        });
    }
    if (!demand) {
        hardViolations.push({
            code: "CLOSED_PROCESS",
            message: "Demand entry does not exist for the assignment",
            employeeId: proposedAssignment.employeeId,
            brandProcessId: proposedAssignment.brandProcessId,
            date: proposedAssignment.date,
            details: {}
        });
    } else if (!demand.isOpen || demand.requiredStaff <= 0) {
        hardViolations.push({
            code: "CLOSED_PROCESS",
            message: "Process is closed or has zero demand on the assignment date",
            employeeId: proposedAssignment.employeeId,
            brandProcessId: proposedAssignment.brandProcessId,
            date: proposedAssignment.date,
            details: {
                isOpen: demand.isOpen,
                requiredStaff: demand.requiredStaff
            }
        });
    } else if (proposedAssignment.assignedMinutes !== demand.workloadMinutes) {
        hardViolations.push({
            code: "DAILY_CAPACITY_EXCEEDED",
            message: "Assigned workload does not match resolved daily demand",
            employeeId: proposedAssignment.employeeId,
            brandProcessId: proposedAssignment.brandProcessId,
            date: proposedAssignment.date,
            details: {
                proposedMinutes: proposedAssignment.assignedMinutes,
                requiredMinutes: demand.workloadMinutes
            }
        });
    }

    hardViolations.push(...evaluateEligibility(prepared, proposedAssignment));
    const availability = evaluateAvailability(
        prepared,
        state,
        proposedAssignment
    );
    hardViolations.push(...availability.hardViolations);
    softViolations.push(...availability.softViolations);
    warnings.push(...availability.warnings);
    hardViolations.push(...evaluateDailyCapacity(prepared, state, proposedAssignment));
    hardViolations.push(...evaluateDuplicateAssignment(state, proposedAssignment));

    if (proposedAssignment.startTime && proposedAssignment.endTime) {
        if (demand
            && proposedAssignment.assignedMinutes !== demand.workloadMinutes) {
            // Workload mismatch is reported above.
        } else if (!validateAssignmentWindow(
            proposedAssignment.startTime,
            proposedAssignment.endTime,
            proposedAssignment.assignedMinutes
        )) {
            hardViolations.push({
                code: "SHIFT_OVERLAP",
                message: "Assignment interval duration is invalid",
                employeeId: proposedAssignment.employeeId,
                brandProcessId: proposedAssignment.brandProcessId,
                date: proposedAssignment.date,
                details: {}
            });
        } else {
            const brandProcess =
                prepared.context.indexes.brandProcessesById
                    .get(proposedAssignment.brandProcessId);
            const windowStart = brandProcess?.windowStart?.slice(0, 5) ?? "09:00";
            const windowEnd = brandProcess?.windowEnd?.slice(0, 5) ?? "18:00";
            if (parseTimeToMinutes(proposedAssignment.startTime) < parseTimeToMinutes(windowStart)
                || parseTimeToMinutes(proposedAssignment.endTime) > parseTimeToMinutes(windowEnd)) {
                hardViolations.push({
                    code: "SHIFT_OVERLAP",
                    message: "Assignment interval is outside the effective scheduling window",
                    employeeId: proposedAssignment.employeeId,
                    brandProcessId: proposedAssignment.brandProcessId,
                    date: proposedAssignment.date,
                    details: { windowStart, windowEnd }
                });
            }
        }
        hardViolations.push(...evaluateShiftOverlap(
            prepared,
            state,
            proposedAssignment
        ));
    } else {
        hardViolations.push({
            code: "SHIFT_OVERLAP",
            message: "Assignment interval is missing",
            employeeId: proposedAssignment.employeeId,
            brandProcessId: proposedAssignment.brandProcessId,
            date: proposedAssignment.date,
            details: {}
        });
    }

    const rest = evaluateMandatoryWeeklyRest(
        prepared,
        state,
        proposedAssignment
    );
    hardViolations.push(...rest.violations);
    warnings.push(...rest.warnings);
    const consecutive = evaluateConsecutiveDays(
        prepared,
        state,
        proposedAssignment
    );
    hardViolations.push(...consecutive.violations);
    warnings.push(...consecutive.warnings);

    void employee;
    return {
        isValid: hardViolations.length === 0,
        hardViolations,
        softViolations,
        warnings
    };
}

export function resolveProposalInterval(
    prepared: PreparedSchedulingContext,
    state: SchedulingState,
    proposal: ProposedAssignment
): ProposedAssignment | null {
    if (proposal.startTime && proposal.endTime) {
        if (!validateAssignmentWindow(
            proposal.startTime,
            proposal.endTime,
            proposal.assignedMinutes
        )) return null;
        return { ...proposal };
    }
    const demand =
        prepared.demandMatrix.byBrandProcessAndDate
            .get(proposal.brandProcessId)
            ?.get(proposal.date);
    if (!demand) return null;
    const brandProcess =
        prepared.context.indexes.brandProcessesById
            .get(proposal.brandProcessId);
    const occupied =
        state.occupiedIntervalsByEmployeeDate
            .get(`${proposal.employeeId}:${proposal.date}`) ?? [];
    const slot = findAvailableTimeSlot(
        occupied,
        proposal.assignedMinutes,
        brandProcess?.windowStart?.slice(0, 5) ?? "09:00",
        brandProcess?.windowEnd?.slice(0, 5) ?? "18:00"
    );
    if (!slot) return null;
    return {
        ...proposal,
        startTime: slot.startTime,
        endTime: slot.endTime
    };
}

export function tryAssign(
    prepared: PreparedSchedulingContext,
    state: SchedulingState,
    proposal: ProposedAssignment
): {
    evaluation: DetailedConstraintEvaluationResult;
    acceptedAssignment: ProposedAssignment | null;
} {
    const resolved = resolveProposalInterval(prepared, state, proposal);
    if (!resolved) {
        const evaluation = evaluateAssignment(prepared, state, proposal);
        evaluation.isValid = false;
        evaluation.hardViolations.push({
            code: "SHIFT_OVERLAP",
            message: "No valid time slot is available",
            employeeId: proposal.employeeId,
            brandProcessId: proposal.brandProcessId,
            date: proposal.date,
            details: {}
        });
        return { evaluation, acceptedAssignment: null };
    }
    const evaluation = evaluateAssignment(prepared, state, resolved);
    if (!evaluation.isValid) {
        return { evaluation, acceptedAssignment: null };
    }
    const assignment = {
        employeeId: resolved.employeeId,
        brandProcessId: resolved.brandProcessId,
        date: resolved.date,
        assignedMinutes: resolved.assignedMinutes,
        startTime: resolved.startTime,
        endTime: resolved.endTime,
        allocationType: resolved.allocationType,
        assignmentSource: resolved.assignmentSource
    };
    addAssignment(state, assignment);
    return { evaluation, acceptedAssignment: resolved };
}
