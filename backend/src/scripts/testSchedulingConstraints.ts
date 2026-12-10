import "dotenv/config";
import pool from "../config/db.js";
import { loadSchedulingContext } from "../scheduler/loaders/schedulingData.loader.js";
import { prepareSchedulingContext } from "../scheduler/planners/prepareSchedulingContext.js";
import { planWeeklyRest } from "../scheduler/planners/weeklyRest.planner.js";
import {
    createSchedulingState,
    cloneSchedulingState
} from "../scheduler/state/schedulingState.js";
import { evaluateAssignment, tryAssign } from "../scheduler/constraints/constraintEvaluator.js";
import type { ProposedAssignment } from "../scheduler/types/result.types.js";

async function main(): Promise<void> {
    try {
        const context = await loadSchedulingContext({ month: 1, year: 2027 });
        const prepared = prepareSchedulingContext(context);
        const restPlan = planWeeklyRest(prepared);
        const state = createSchedulingState();

        let validProposal: ProposedAssignment | null = null;
        let capacityRejected = false;
        let overlapRejected = false;
        let leaveRejected = false;
        let fixedRestRejected = false;
        let duplicateRejected = false;
        let crossPodEligibility = false;

        for (const employee of context.employees) {
            for (const date of context.dates) {
                const availability =
                    prepared.availabilityMatrix.byEmployeeAndDate
                        .get(employee.id)?.get(date);
                if (!availability?.isAvailable) continue;
                const allocation =
                    (context.indexes.allocationsByEmployeeId.get(employee.id) ?? [])
                        .find(item => item.isActive);
                if (!allocation) continue;
                const demand =
                    prepared.demandMatrix.byBrandProcessAndDate
                        .get(allocation.brandProcessId)?.get(date);
                if (!demand?.isOpen || demand.requiredStaff <= 0) continue;

                const proposal = {
                    employeeId: employee.id,
                    brandProcessId: allocation.brandProcessId,
                    date,
                    assignedMinutes: demand.workloadMinutes,
                    startTime: demand.windowStart?.slice(0, 5) ?? "09:00",
                    endTime: demand.windowEnd?.slice(0, 5) ?? "18:00",
                    allocationType: allocation.allocationType,
                    assignmentSource: "GENERATED" as const
                };
                const evaluation = evaluateAssignment(prepared, state, proposal);
                if (evaluation.isValid) {
                    validProposal = proposal;
                    break;
                }
                if (evaluation.hardViolations.some(item => item.code === "DAILY_CAPACITY_EXCEEDED")) capacityRejected = true;
            }
            if (validProposal) break;
        }

        for (const employee of context.employees) {
            const leave = context.leaves.find(item =>
                item.employeeId === employee.id
                && item.status === "APPROVED"
            );
            const allocation =
                (context.indexes.allocationsByEmployeeId.get(employee.id) ?? [])
                    .find(item => item.isActive);
            if (!leave || !allocation) continue;
            const date = leave.startDate;
            const demand =
                prepared.demandMatrix.byBrandProcessAndDate
                    .get(allocation.brandProcessId)?.get(date);
            if (demand?.isOpen) {
                const leaveProposal: ProposedAssignment = {
                    employeeId: employee.id,
                    brandProcessId: allocation.brandProcessId,
                    date,
                    assignedMinutes: demand.workloadMinutes,
                    startTime: demand.windowStart?.slice(0, 5) ?? "09:00",
                    endTime: demand.windowEnd?.slice(0, 5) ?? "18:00",
                    allocationType: allocation.allocationType,
                    assignmentSource: "GENERATED"
                };
                leaveRejected = !evaluateAssignment(prepared, state, leaveProposal).isValid;
                break;
            }
        }

        const firstCandidatePool = prepared.candidateMatrix.byDate.values().next().value
            ?.find((pool: { candidates: Array<{ employeeId: number; allocationType: "PRIMARY" | "BACKUP" }> }) =>
                pool.candidates.length > 0
            );
        if (firstCandidatePool) {
            const candidate = firstCandidatePool.candidates[0];
            const demand =
                prepared.demandMatrix.byBrandProcessAndDate
                    .get(firstCandidatePool.brandProcessId)?.get(firstCandidatePool.date);
            if (demand) {
                const crossPodProposal: ProposedAssignment = {
                    employeeId: candidate.employeeId,
                    brandProcessId: firstCandidatePool.brandProcessId,
                    date: firstCandidatePool.date,
                    assignedMinutes: demand.workloadMinutes,
                    startTime: demand.windowStart?.slice(0, 5) ?? "09:00",
                    endTime: demand.windowEnd?.slice(0, 5) ?? "18:00",
                    allocationType: candidate.allocationType,
                    assignmentSource: "GENERATED"
                };
                const employee = context.employees.find(item => item.id === candidate.employeeId);
                if (employee) {
                    const brand = context.brands.find(item =>
                        item.id === context.brandProcesses.find(bp => bp.id === firstCandidatePool.brandProcessId)?.brandId
                    );
                    crossPodEligibility = Boolean(
                        brand
                        && employee.podId !== brand.podId
                        && evaluateAssignment(prepared, state, crossPodProposal).isValid
                    );
                }
            }
        }
        if (validProposal) {
            const clone = cloneSchedulingState(state);
            const tryResult = tryAssign(prepared, clone, validProposal);
            if (tryResult.acceptedAssignment) {
                const duplicateEvaluation = evaluateAssignment(
                    prepared,
                    clone,
                    validProposal
                );
                duplicateRejected =
                    duplicateEvaluation.hardViolations
                        .some(item => item.code === "DUPLICATE_ASSIGNMENT");

                const occupied = clone.occupiedIntervalsByEmployeeDate
                    .get(`${validProposal.employeeId}:${validProposal.date}`) ?? [];
                const overlappingProposal = validProposal.startTime && validProposal.endTime
                    ? {
                        ...validProposal,
                        startTime: occupied[0]?.startTime ?? validProposal.startTime,
                        endTime: occupied[0]?.endTime ?? validProposal.endTime
                    }
                    : validProposal;
                overlapRejected = !evaluateAssignment(
                    prepared,
                    clone,
                    overlappingProposal
                ).isValid;
            }
        }
        if (restPlan.plans.some(plan => plan.plannedRestDays.length > 0)) {
            fixedRestRejected = restPlan.plans.some(plan =>
                plan.plannedRestDays.some(rest => rest.source === "FIXED_WEEKLY_OFF")
            );
        }

        console.log(JSON.stringify({
            month: context.month,
            year: context.year,
            restPlanningMetrics: restPlan.metrics,
            restPlanningWarningCount: restPlan.warnings.length,
            validProposalFound: validProposal !== null,
            dailyCapacityRejectionAvailable: capacityRejected,
            shiftOverlapRejectionDemonstrated: overlapRejected,
            approvedLeaveRejectionDemonstrated: leaveRejected,
            fixedRestPlanGenerated: fixedRestRejected,
            duplicateRejectionDemonstrated: duplicateRejected,
            crossPodEligibilityDemonstrated: crossPodEligibility
        }, null, 2));
    } finally {
        await pool.end();
    }
}

main().catch(error => {
    console.error(
        "Scheduling constraint verification failed:",
        error instanceof Error ? error.message : "Unknown error"
    );
    process.exitCode = 1;
});
