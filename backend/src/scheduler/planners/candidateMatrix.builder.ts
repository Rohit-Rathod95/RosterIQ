import type { SchedulingContext } from "../types/scheduler.types.js";
import type {
    AvailabilityMatrix,
    CandidateMatrix,
    DailyCandidatePool,
    DemandMatrix,
    ExcludedCandidate,
    SchedulingCandidate
} from "../types/matrix.types.js";

export function buildCandidateMatrix(
    context: SchedulingContext,
    demandMatrix: DemandMatrix,
    availabilityMatrix: AvailabilityMatrix
): CandidateMatrix {
    const byBrandProcessAndDate =
        new Map<number, Map<string, DailyCandidatePool>>();
    const byDate = new Map<string, DailyCandidatePool[]>();
    const byBrandProcess = new Map<number, DailyCandidatePool[]>();

    for (const demand of demandMatrix.openPositiveDemands) {
        const brandProcess =
            context.indexes.brandProcessesById.get(demand.brandProcessId);
        if (!brandProcess) continue;

        const allocations =
            context.indexes.allocationsByBrandProcessId.get(demand.brandProcessId) ?? [];
        const candidates: SchedulingCandidate[] = [];
        const excludedCandidates: ExcludedCandidate[] = [];

        for (const allocation of allocations) {
            if (!allocation.isActive) {
                excludedCandidates.push({
                    employeeId: allocation.employeeId,
                    reasonCodes: ["INACTIVE_ALLOCATION"]
                });
                continue;
            }

            const employee =
                context.indexes.employeesById.get(allocation.employeeId);
            if (!employee) {
                excludedCandidates.push({
                    employeeId: allocation.employeeId,
                    reasonCodes: ["INACTIVE_EMPLOYEE"]
                });
                continue;
            }
            if (!employee.isActive) {
                excludedCandidates.push({
                    employeeId: allocation.employeeId,
                    reasonCodes: ["INACTIVE_EMPLOYEE"]
                });
                continue;
            }
            const pod = context.indexes.podsById.get(employee.podId);
            if (!pod?.isActive) {
                excludedCandidates.push({
                    employeeId: employee.id,
                    reasonCodes: ["INACTIVE_POD"]
                });
                continue;
            }

            const availability =
                availabilityMatrix.byEmployeeAndDate
                    .get(employee.id)?.get(demand.date);
            if (!availability?.isAvailable) {
                const reasonCodes =
                    availability?.hardBlockers.map(blocker => blocker) ??
                    ["INACTIVE_EMPLOYEE"];
                excludedCandidates.push({
                    employeeId: employee.id,
                    reasonCodes
                });
                continue;
            }

            if (employee.dailyCapacityMinutes < demand.workloadMinutes) {
                excludedCandidates.push({
                    employeeId: employee.id,
                    reasonCodes: ["DAILY_CAPACITY_BELOW_WORKLOAD"]
                });
                continue;
            }

            candidates.push({
                employeeId: employee.id,
                employeeCode: employee.employeeCode,
                fullName: employee.fullName,
                employeePodId: employee.podId,
                brandProcessId: demand.brandProcessId,
                allocationType: allocation.allocationType,
                skillLevel: allocation.skillLevel,
                dailyCapacityMinutes: employee.dailyCapacityMinutes,
                hasPreferredWeeklyOff: availability.hasPreferredWeeklyOff,
                hasPendingLeave: availability.hasPendingLeave
            });
        }

        candidates.sort((a, b) => {
            const allocationPriority =
                a.allocationType === "PRIMARY" ? 0 : 1;
            const otherAllocationPriority =
                b.allocationType === "PRIMARY" ? 0 : 1;
            if (allocationPriority !== otherAllocationPriority) {
                return allocationPriority - otherAllocationPriority;
            }
            if (a.skillLevel !== b.skillLevel) {
                return b.skillLevel - a.skillLevel;
            }
            return a.employeeId - b.employeeId;
        });

        const primaryCandidates =
            candidates.filter(candidate => candidate.allocationType === "PRIMARY");
        const backupCandidates =
            candidates.filter(candidate => candidate.allocationType === "BACKUP");
        const totalCandidateCount = candidates.length;
        const candidateSlack = totalCandidateCount - demand.requiredStaff;
        const potentialShortage = Math.max(
            0,
            demand.requiredStaff - totalCandidateCount
        );

        const pool: DailyCandidatePool = {
            brandProcessId: demand.brandProcessId,
            date: demand.date,
            requiredStaff: demand.requiredStaff,
            candidates,
            primaryCandidates,
            backupCandidates,
            totalCandidateCount,
            primaryCandidateCount: primaryCandidates.length,
            backupCandidateCount: backupCandidates.length,
            excludedCandidates,
            candidateSlack,
            potentialShortage
        };

        const processPools =
            byBrandProcessAndDate.get(demand.brandProcessId) ??
            new Map<string, DailyCandidatePool>();
        processPools.set(demand.date, pool);
        byBrandProcessAndDate.set(demand.brandProcessId, processPools);

        const datePools = byDate.get(demand.date) ?? [];
        datePools.push(pool);
        byDate.set(demand.date, datePools);

        const processPoolList =
            byBrandProcess.get(demand.brandProcessId) ?? [];
        processPoolList.push(pool);
        byBrandProcess.set(demand.brandProcessId, processPoolList);
    }

    return {
        byBrandProcessAndDate,
        byDate,
        byBrandProcess
    };
}
