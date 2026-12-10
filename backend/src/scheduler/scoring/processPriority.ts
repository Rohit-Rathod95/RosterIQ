import type { ProcessPriorityEvaluation } from "../types/scoring.types.js";
import type { PreparedSchedulingContext } from "../types/matrix.types.js";
import type { SchedulingState } from "../types/state.types.js";

export function evaluateProcessPriority(
    prepared: PreparedSchedulingContext,
    state: SchedulingState,
    brandProcessId: number,
    date: string,
    validCandidateCount: number
): ProcessPriorityEvaluation {
    const demand =
        prepared.demandMatrix.byBrandProcessAndDate
            .get(brandProcessId)?.get(date);
    const brandProcess =
        prepared.context.indexes.brandProcessesById.get(brandProcessId);
    const brand =
        brandProcess
            ? prepared.context.indexes.brandsById.get(brandProcess.brandId)
            : undefined;
    const assignedStaff =
        state.assignmentsByBrandProcessDate
            .get(`${brandProcessId}:${date}`)?.length ?? 0;
    const requiredStaff = demand?.requiredStaff ?? 0;
    const remainingDemand = Math.max(0, requiredStaff - assignedStaff);
    const candidateSlack = validCandidateCount - remainingDemand;
    return {
        brandProcessId,
        date,
        requiredStaff,
        assignedStaff,
        remainingDemand,
        validCandidateCount,
        candidateSlack,
        brandPriority: brand?.priority ?? 0,
        workloadMinutes: demand?.workloadMinutes ?? brandProcess?.workloadMinutes ?? 0
    };
}

export function compareProcessPriority(
    a: ProcessPriorityEvaluation,
    b: ProcessPriorityEvaluation
): number {
    if (a.candidateSlack !== b.candidateSlack) {
        return a.candidateSlack - b.candidateSlack;
    }
    if (a.brandPriority !== b.brandPriority) {
        return b.brandPriority - a.brandPriority;
    }
    if (a.remainingDemand !== b.remainingDemand) {
        return b.remainingDemand - a.remainingDemand;
    }
    if (a.workloadMinutes !== b.workloadMinutes) {
        return b.workloadMinutes - a.workloadMinutes;
    }
    if (a.brandProcessId !== b.brandProcessId) {
        return a.brandProcessId - b.brandProcessId;
    }
    return a.date.localeCompare(b.date);
}
