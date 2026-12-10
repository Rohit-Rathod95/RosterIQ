import type { PreparedSchedulingContext } from "../types/matrix.types.js";
import type {
    GreedySchedulerConfig,
    ProcessPriorityEvaluation,
    RankedSchedulingCandidate
} from "../types/scoring.types.js";
import type {
    SchedulingResult,
    UnfilledDemand,
    GreedyDecisionTrace,
    ConstraintViolationSummary
} from "../types/result.types.js";
import type { ProposedAssignment } from "../types/result.types.js";
import type { RestPlanningResult } from "../types/rest.types.js";
import { DEFAULT_GREEDY_CONFIG, validateGreedyConfig } from "../scoring/scoring.config.js";
import { compareProcessPriority, evaluateProcessPriority } from "../scoring/processPriority.js";
import { scoreEmployeeCandidate } from "../scoring/employeeScore.js";
import { planWeeklyRest } from "../planners/weeklyRest.planner.js";
import {
    createSchedulingState,
    addAssignment,
    getAssignedMinutes,
    getMonthlyAssignedMinutes,
    hasExistingProcessAssignment,
    cloneSchedulingState,
    removeAssignment
} from "../state/schedulingState.js";
import type { SchedulingState } from "../types/state.types.js";
import {
    resolveProposalInterval,
    evaluateAssignment,
    tryAssign
} from "../constraints/constraintEvaluator.js";
import { intervalsOverlap } from "../utils/time.utils.js";
import {
    finalizeRosterDays,
    calculateEmployeeWorkloadMetrics
} from "../utils/rosterFinalizer.js";
import { calculateSchedulingMetrics } from "../utils/schedulingMetrics.js";

function clamp(value: number): number {
    if (!Number.isFinite(value)) return 0;
    return Math.max(0, Math.min(100, value));
}

function validatePreparedContext(
    preparedContext: PreparedSchedulingContext
): void {
    if (!preparedContext?.context) {
        throw new Error("Prepared scheduling context is missing");
    }
    if (!Array.isArray(preparedContext.context.dates)
        || !preparedContext.demandMatrix
        || !preparedContext.availabilityMatrix
        || !preparedContext.candidateMatrix) {
        throw new Error("Prepared scheduling context is incomplete");
    }
    if (!preparedContext.context.indexes) {
        throw new Error("Prepared scheduling context indexes are missing");
    }
}

function recordGenerationLimitShortages(
    preparedContext: PreparedSchedulingContext,
    state: SchedulingState,
    unfilledDemands: UnfilledDemand[]
): void {
    const recorded =
        new Set(unfilledDemands.map(item =>
            `${item.brandProcessId}:${item.date}`
        ));
    for (const date of preparedContext.context.dates) {
        const demands =
            preparedContext.demandMatrix.byDate.get(date) ?? [];
        for (const demand of demands) {
            if (!demand.isOpen || demand.requiredStaff <= 0) continue;
            const key = `${demand.brandProcessId}:${date}`;
            if (recorded.has(key)) continue;
            const assignedStaff =
                state.assignmentsByBrandProcessDate
                    .get(key)?.length ?? 0;
            const remainingDemand =
                Math.max(0, demand.requiredStaff - assignedStaff);
            if (remainingDemand === 0) continue;
            const pool =
                preparedContext.candidateMatrix
                    .byBrandProcessAndDate
                    .get(demand.brandProcessId)?.get(date);
            unfilledDemands.push({
                brandProcessId: demand.brandProcessId,
                brandId: demand.brandId,
                processId: demand.processId,
                date,
                requiredStaff: demand.requiredStaff,
                assignedStaff,
                missingStaff: remainingDemand,
                reasonCodes: ["GENERATION_LIMIT_REACHED"],
                initialCandidateCount: pool?.totalCandidateCount ?? 0,
                remainingValidCandidateCount: 0,
                rejectionReasonCounts: {}
            });
            recorded.add(key);
        }
    }
}

function seedRestPlan(
    state: SchedulingState,
    restPlan: RestPlanningResult
): void {
    for (const plan of restPlan.plans) {
        const restDates =
            state.plannedRestDaysByEmployee.get(plan.employeeId) ?? new Set<string>();
        for (const restDay of plan.plannedRestDays) {
            restDates.add(restDay.date);
        }
        state.plannedRestDaysByEmployee.set(plan.employeeId, restDates);
    }
}

export function generateGreedyRoster(
    preparedContext: PreparedSchedulingContext,
    inputConfig?: GreedySchedulerConfig
): SchedulingResult {
    const startedAt = Date.now();
    validatePreparedContext(preparedContext);
    const config = validateGreedyConfig(
        inputConfig ?? DEFAULT_GREEDY_CONFIG
    );

    if (!preparedContext.context
        || preparedContext.context.dates.length === 0) {
        const restPlan = planWeeklyRest(preparedContext);
        const state = createSchedulingState();
        seedRestPlan(state, restPlan);
        const rosterDays = finalizeRosterDays(preparedContext, state);
        const metrics = calculateSchedulingMetrics(
            preparedContext,
            state,
            rosterDays,
            [],
            restPlan.metrics,
            Date.now() - startedAt
        );
        return {
            month: preparedContext.context.month,
            year: preparedContext.context.year,
            generationMethod: "GREEDY",
            generationStatus: "COMPLETE_COVERAGE",
            rosterDays,
            assignments: [],
            unfilledDemand: [],
            unfilledDemands: [],
            warnings: [],
            validationSummary: {
                isValid: true,
                violations: [],
                unknownBoundaryCompliant: false
            },
            metrics,
            employeeWorkloadMetrics:
                calculateEmployeeWorkloadMetrics(
                    preparedContext,
                    state,
                    rosterDays
                ),
            restPlanningMetrics: restPlan.metrics,
            decisionTraces: config.collectDecisionTrace ? [] : undefined
        };
    }

    const restPlan = planWeeklyRest(preparedContext);
    const historicalWorking = new Map<number, Set<string>>();
    const followingWorking = new Map<number, Set<string>>();
    for (const record of preparedContext.context.historicalRosterDays) {
        if (record.dayStatus === "WORKING" || record.assignmentCount > 0) {
            const dates = historicalWorking.get(record.employeeId) ?? new Set<string>();
            dates.add(record.date);
            historicalWorking.set(record.employeeId, dates);
        }
    }
    for (const record of preparedContext.context.followingRosterDays) {
        if (record.dayStatus === "WORKING" || record.assignmentCount > 0) {
            const dates = followingWorking.get(record.employeeId) ?? new Set<string>();
            dates.add(record.date);
            followingWorking.set(record.employeeId, dates);
        }
    }
    const state = createSchedulingState(historicalWorking, followingWorking);
    seedRestPlan(state, restPlan);

    const unfilledDemands: UnfilledDemand[] = [];
    const decisionTraces: GreedyDecisionTrace[] = [];
    const warnings: Array<{
        code: string;
        message: string;
        date?: string;
        employeeId?: number;
        brandProcessId?: number;
    }> = [];
    let interrupted = false;
    let assignmentAttempts = 0;
    let schedulingIterations = 0;

    for (const date of preparedContext.context.dates) {
        const demands =
            preparedContext.demandMatrix.byDate.get(date) ??
            [];
        const queue = demands
            .filter(demand =>
                demand.isOpen
                && demand.requiredStaff > 0
            )
            .map(demand => ({
                brandProcessId: demand.brandProcessId,
                date
            }));

        while (queue.length > 0) {
            schedulingIterations++;
            if (schedulingIterations > config.maximumSchedulingIterations) {
                interrupted = true;
                recordGenerationLimitShortages(
                    preparedContext,
                    state,
                    unfilledDemands
                );
                queue.length = 0;
                break;
            }

            const priorities: ProcessPriorityEvaluation[] = [];
            for (const item of queue) {
                const pool =
                    preparedContext.candidateMatrix.byBrandProcessAndDate
                        .get(item.brandProcessId)?.get(date);
                let validCount = 0;
                if (pool) {
                    for (const candidate of pool.candidates) {
                        if (hasExistingProcessAssignment(
                            state,
                            candidate.employeeId,
                            item.brandProcessId,
                            date
                        )) continue;
                        const proposal: ProposedAssignment = {
                            employeeId: candidate.employeeId,
                            brandProcessId: item.brandProcessId,
                            date,
                            assignedMinutes:
                                preparedContext.demandMatrix
                                    .byBrandProcessAndDate
                                    .get(item.brandProcessId)?.get(date)
                                    ?.workloadMinutes ?? 0,
                            startTime: null,
                            endTime: null,
                            allocationType: candidate.allocationType,
                            assignmentSource: "GENERATED"
                        };
                        const resolved =
                            resolveProposalInterval(
                                preparedContext,
                                state,
                                proposal
                            );
                        if (!resolved) continue;
                        const evaluation =
                            evaluateAssignment(
                                preparedContext,
                                state,
                                resolved
                            );
                        if (evaluation.isValid) validCount++;
                    }
                }
                priorities.push(
                    evaluateProcessPriority(
                        preparedContext,
                        state,
                        item.brandProcessId,
                        date,
                        validCount
                    )
                );
            }
            priorities.sort(compareProcessPriority);
            const selectedPriority = priorities[0];
            if (!selectedPriority) break;
            const queueIndex = queue.findIndex(
                item =>
                    item.brandProcessId === selectedPriority.brandProcessId
                    && item.date === selectedPriority.date
            );

            const demand =
                preparedContext.demandMatrix.byBrandProcessAndDate
                    .get(selectedPriority.brandProcessId)?.get(date);
            const pool =
                preparedContext.candidateMatrix.byBrandProcessAndDate
                    .get(selectedPriority.brandProcessId)?.get(date);
            if (!demand) {
                if (queueIndex >= 0) queue.splice(queueIndex, 1);
                continue;
            }
            const assignedStaff =
                state.assignmentsByBrandProcessDate
                    .get(`${selectedPriority.brandProcessId}:${date}`)?.length ?? 0;
            if (assignedStaff >= demand.requiredStaff) {
                if (queueIndex >= 0) queue.splice(queueIndex, 1);
                continue;
            }

            const rankedCandidates: RankedSchedulingCandidate[] = [];
            const rejectionReasonCounts: Record<string, number> = {};
            let remainingValidCandidateCount = 0;

            for (const candidate of pool?.candidates ?? []) {
                if (hasExistingProcessAssignment(
                    state,
                    candidate.employeeId,
                    selectedPriority.brandProcessId,
                    date
                )) continue;
                const proposal: ProposedAssignment = {
                    employeeId: candidate.employeeId,
                    brandProcessId: selectedPriority.brandProcessId,
                    date,
                    assignedMinutes: demand.workloadMinutes,
                    startTime: null,
                    endTime: null,
                    allocationType: candidate.allocationType,
                    assignmentSource: "GENERATED"
                };
                const resolved =
                    resolveProposalInterval(
                        preparedContext,
                        state,
                        proposal
                    );
                if (!resolved) {
                    rejectionReasonCounts["SHIFT_OVERLAP"] =
                        (rejectionReasonCounts["SHIFT_OVERLAP"] ?? 0) + 1;
                    continue;
                }
                const evaluation =
                    evaluateAssignment(
                        preparedContext,
                        state,
                        resolved
                    );
                if (!evaluation.isValid) {
                    for (const violation of evaluation.hardViolations) {
                        rejectionReasonCounts[violation.code] =
                            (rejectionReasonCounts[violation.code] ?? 0) + 1;
                    }
                    continue;
                }
                remainingValidCandidateCount++;
                const score =
                    scoreEmployeeCandidate(
                        preparedContext,
                        state,
                        config,
                        candidate.employeeId,
                        selectedPriority.brandProcessId,
                        date,
                        candidate.allocationType,
                        candidate.skillLevel
                    );
                rankedCandidates.push({
                    employeeId: candidate.employeeId,
                    allocationType: candidate.allocationType,
                    skillLevel: candidate.skillLevel,
                    dailyCapacityUsed:
                        getAssignedMinutes(
                            state,
                            candidate.employeeId,
                            date
                        ),
                    scoreBreakdown: score
                });
            }

            rankedCandidates.sort((a, b) => {
                if (a.scoreBreakdown.finalScore !== b.scoreBreakdown.finalScore) {
                    return b.scoreBreakdown.finalScore -
                        a.scoreBreakdown.finalScore;
                }
                if (a.allocationType !== b.allocationType) {
                    return a.allocationType === "PRIMARY" ? -1 : 1;
                }
                if (a.skillLevel !== b.skillLevel) {
                    return b.skillLevel - a.skillLevel;
                }
                if (a.scoreBreakdown.factors.fairnessFactor
                    !== b.scoreBreakdown.factors.fairnessFactor) {
                    return b.scoreBreakdown.factors.fairnessFactor
                        - a.scoreBreakdown.factors.fairnessFactor;
                }
                if (a.dailyCapacityUsed !== b.dailyCapacityUsed) {
                    return a.dailyCapacityUsed - b.dailyCapacityUsed;
                }
                return a.employeeId - b.employeeId;
            });

            let committed = false;
            for (const rankedCandidate of rankedCandidates) {
                assignmentAttempts++;
                if (assignmentAttempts > config.maximumAssignmentAttempts) {
                    interrupted = true;
                    recordGenerationLimitShortages(
                        preparedContext,
                        state,
                        unfilledDemands
                    );
                    break;
                }
                const candidate =
                    pool?.candidates.find(
                        item => item.employeeId === rankedCandidate.employeeId
                    );
                if (!candidate) continue;
                const proposal: ProposedAssignment = {
                    employeeId: candidate.employeeId,
                    brandProcessId: selectedPriority.brandProcessId,
                    date,
                    assignedMinutes: demand.workloadMinutes,
                    startTime: null,
                    endTime: null,
                    allocationType: candidate.allocationType,
                    assignmentSource: "GENERATED"
                };
                const tryResult =
                    tryAssign(
                        preparedContext,
                        state,
                        proposal
                    );
                if (tryResult.acceptedAssignment) {
                    committed = true;
                    if (config.collectDecisionTrace
                        && decisionTraces.length
                            < config.maximumDiagnosticTraceEntries) {
                        decisionTraces.push({
                            date,
                            brandProcessId: selectedPriority.brandProcessId,
                            remainingDemand: selectedPriority.remainingDemand,
                            candidateSlack: selectedPriority.candidateSlack,
                            selectedEmployeeId: candidate.employeeId,
                            allocationType: candidate.allocationType,
                            scoreBreakdown: {
                                finalScore: rankedCandidate.scoreBreakdown.finalScore,
                                primary: rankedCandidate.scoreBreakdown.primaryAllocationContribution,
                                skill: rankedCandidate.scoreBreakdown.skillContribution,
                                continuity: rankedCandidate.scoreBreakdown.continuityContribution,
                                fairness: rankedCandidate.scoreBreakdown.fairnessContribution,
                                weeklyOff: rankedCandidate.scoreBreakdown.weeklyOffPreferenceContribution
                            },
                            rejectedCandidateReasonCounts: { ...rejectionReasonCounts },
                            assignmentInterval: {
                                startTime:
                                    tryResult.acceptedAssignment.startTime ?? "09:00",
                                endTime:
                                    tryResult.acceptedAssignment.endTime ?? "09:00"
                            }
                        });
                    }
                    break;
                }
                for (const violation of tryResult.evaluation.hardViolations) {
                    rejectionReasonCounts[violation.code] =
                        (rejectionReasonCounts[violation.code] ?? 0) + 1;
                }
            }

            if (interrupted) break;
            if (committed) continue;

            const remainingDemand =
                Math.max(
                    0,
                    demand.requiredStaff -
                    (state.assignmentsByBrandProcessDate
                        .get(`${selectedPriority.brandProcessId}:${date}`)
                        ?.length ?? 0)
                );
            const reasonCodes: string[] = [];
            if (!pool || pool.totalCandidateCount === 0) {
                reasonCodes.push("NO_ACTIVE_ALLOCATIONS");
            }
            if (pool) {
                for (const excluded of pool.excludedCandidates) {
                    for (const reasonCode of excluded.reasonCodes) {
                        reasonCodes.push(reasonCode);
                        rejectionReasonCounts[reasonCode] =
                            (rejectionReasonCounts[reasonCode] ?? 0) + 1;
                    }
                }
            }
            if (remainingValidCandidateCount === 0) {
                reasonCodes.push("NO_AVAILABLE_EMPLOYEES");
            }
            for (const code of Object.keys(rejectionReasonCounts)) {
                reasonCodes.push(code);
            }
            unfilledDemands.push({
                brandProcessId: selectedPriority.brandProcessId,
                brandId: demand.brandId,
                processId: demand.processId,
                date,
                requiredStaff: demand.requiredStaff,
                assignedStaff:
                    demand.requiredStaff - remainingDemand,
                missingStaff: remainingDemand,
                reasonCodes:
                    [...new Set(reasonCodes)].length > 0
                        ? [...new Set(reasonCodes)]
                        : ["INSUFFICIENT_ELIGIBLE_EMPLOYEES"],
                initialCandidateCount: pool?.totalCandidateCount ?? 0,
                remainingValidCandidateCount,
                rejectionReasonCounts: { ...rejectionReasonCounts }
            });
            if (queueIndex >= 0) queue.splice(queueIndex, 1);
        }
        if (interrupted) break;
    }

    const rosterDays =
        finalizeRosterDays(preparedContext, state);
    const employeeWorkloadMetrics =
        calculateEmployeeWorkloadMetrics(
            preparedContext,
            state,
            rosterDays
        );
    const metrics =
        calculateSchedulingMetrics(
            preparedContext,
            state,
            rosterDays,
            unfilledDemands,
            restPlan.metrics,
            Date.now() - startedAt
        );
    metrics.preferredOffViolationCount =
        employeeWorkloadMetrics.reduce(
            (total, employee) =>
                total + employee.preferredOffViolations,
            0
        );

    const violations: ConstraintViolationSummary[] = [];
    for (const warning of restPlan.warnings) {
        warnings.push({
            code: warning.code,
            message: warning.message,
            employeeId: warning.employeeId,
            date: warning.date
        });
    }
    for (const restWarning of preparedContext.warnings) {
        warnings.push({
            code: restWarning.code,
            message: restWarning.message,
            brandProcessId: restWarning.brandProcessId,
            date: restWarning.date,
            employeeId: restWarning.employeeId
        });
    }

    const allAssignments: ProposedAssignment[] =
        [...state.assignmentsByEmployeeDate.values()]
            .flat()
            .map(assignment => ({
                employeeId: assignment.employeeId,
                brandProcessId: assignment.brandProcessId,
                date: assignment.date,
                assignedMinutes: assignment.assignedMinutes,
                startTime: assignment.startTime,
                endTime: assignment.endTime,
                allocationType: assignment.allocationType,
                assignmentSource: assignment.assignmentSource
            }));
    const validationViolationMap =
        new Map<string, ConstraintViolationSummary>();
    const staffingByProcessDate = new Map<string, number>();
    const employeeDateAssignments =
        new Map<string, ProposedAssignment[]>();
    const duplicateAssignmentKeys = new Set<string>();
    for (const assignment of allAssignments) {
        const employee =
            preparedContext.context.indexes.employeesById
                .get(assignment.employeeId);
        const brandProcess =
            preparedContext.context.indexes.brandProcessesById
                .get(assignment.brandProcessId);
        if (!employee || !brandProcess) {
            const key = `INVALID_ENTITY:${assignment.employeeId}:${assignment.brandProcessId}:${assignment.date}`;
            validationViolationMap.set(key, {
                code: "INVALID_ENTITY",
                message: "Assignment references an unknown employee or brand-process",
                employeeId: assignment.employeeId,
                brandProcessId: assignment.brandProcessId,
                date: assignment.date
            });
        }
        const duplicateKey =
            `${assignment.employeeId}:${assignment.brandProcessId}:${assignment.date}`;
        if (duplicateAssignmentKeys.has(duplicateKey)) {
            validationViolationMap.set(`DUPLICATE_ASSIGNMENT:${duplicateKey}`, {
                code: "DUPLICATE_ASSIGNMENT",
                message: "Employee is assigned more than once to the same process and date",
                employeeId: assignment.employeeId,
                brandProcessId: assignment.brandProcessId,
                date: assignment.date
            });
        }
        duplicateAssignmentKeys.add(duplicateKey);
        const employeeDateKey =
            `${assignment.employeeId}:${assignment.date}`;
        const employeeDateList =
            employeeDateAssignments.get(employeeDateKey) ?? [];
        employeeDateList.push(assignment);
        employeeDateAssignments.set(employeeDateKey, employeeDateList);
        if (!preparedContext.context.dates.includes(assignment.date)
            || assignment.assignedMinutes <= 0) {
            const key = `INVALID_ASSIGNMENT:${assignment.employeeId}:${assignment.brandProcessId}:${assignment.date}`;
            validationViolationMap.set(key, {
                code: "INVALID_ASSIGNMENT",
                message: "Assignment is outside the month or has non-positive duration",
                employeeId: assignment.employeeId,
                brandProcessId: assignment.brandProcessId,
                date: assignment.date
            });
        }
        const demand =
            preparedContext.demandMatrix.byBrandProcessAndDate
                .get(assignment.brandProcessId)?.get(assignment.date);
        if (!demand?.isOpen
            || assignment.assignedMinutes !== demand.workloadMinutes) {
            const key = `INVALID_DEMAND:${assignment.employeeId}:${assignment.brandProcessId}:${assignment.date}`;
            validationViolationMap.set(key, {
                code: "INVALID_DEMAND",
                message: "Assignment has invalid demand or workload",
                employeeId: assignment.employeeId,
                brandProcessId: assignment.brandProcessId,
                date: assignment.date
            });
        }
        const staffingKey =
            `${assignment.brandProcessId}:${assignment.date}`;
        staffingByProcessDate.set(
            staffingKey,
            (staffingByProcessDate.get(staffingKey) ?? 0) + 1
        );
        const clone = cloneSchedulingState(state);
        removeAssignment(
            clone,
            assignment.employeeId,
            assignment.brandProcessId,
            assignment.date
        );
        const evaluation =
            evaluateAssignment(preparedContext, clone, assignment);
        for (const violation of evaluation.hardViolations) {
            const key =
                `${violation.code}:${assignment.employeeId}:${assignment.brandProcessId}:${assignment.date}`;
            validationViolationMap.set(key, {
                code: violation.code,
                message: violation.message,
                employeeId: assignment.employeeId,
                brandProcessId: assignment.brandProcessId,
                date: assignment.date
            });
        }
    }
    for (const [key, assignedCount] of staffingByProcessDate) {
        const [brandProcessIdText, date] = key.split(":");
        const brandProcessId = Number(brandProcessIdText);
        const demand =
            preparedContext.demandMatrix.byBrandProcessAndDate
                .get(brandProcessId)?.get(date);
        if (demand && assignedCount > demand.requiredStaff) {
            const violationKey = `OVERSTAFFED:${brandProcessId}:${date}`;
            validationViolationMap.set(violationKey, {
                code: "OVERSTAFFED",
                message: "Automatic generation assigned more employees than required",
                brandProcessId,
                date
            });
        }
    }
    for (const [employeeDateKey, assignments] of employeeDateAssignments) {
        const [employeeIdText, date] = employeeDateKey.split(":");
        const employeeId = Number(employeeIdText);
        const employee =
            preparedContext.context.indexes.employeesById.get(employeeId);
        if (!employee) continue;
        const totalMinutes = assignments.reduce(
            (total, assignment) => total + assignment.assignedMinutes,
            0
        );
        if (totalMinutes > employee.dailyCapacityMinutes) {
            validationViolationMap.set(
                `DAILY_CAPACITY_EXCEEDED:${employeeId}:${date}`,
                {
                    code: "DAILY_CAPACITY_EXCEEDED",
                    message: "Employee assignments exceed daily capacity",
                    employeeId,
                    date
                }
            );
        }
        for (let first = 0; first < assignments.length; first++) {
            const a = assignments[first];
            if (!a.startTime || !a.endTime) continue;
            for (let second = first + 1; second < assignments.length; second++) {
                const b = assignments[second];
                if (!b.startTime || !b.endTime) continue;
                if (intervalsOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) {
                    validationViolationMap.set(
                        `SHIFT_OVERLAP:${employeeId}:${date}:${a.brandProcessId}:${b.brandProcessId}`,
                        {
                            code: "SHIFT_OVERLAP",
                            message: "Employee has overlapping assignment intervals",
                            employeeId,
                            date
                        }
                    );
                }
            }
        }
    }
    for (const rosterDay of rosterDays) {
        const hasAssignments =
            (state.assignmentsByEmployeeDate
                .get(`${rosterDay.employeeId}:${rosterDay.date}`)
                ?.length ?? 0) > 0;
        if (rosterDay.dayStatus === "WORKING" && !hasAssignments) {
            validationViolationMap.set(
                `ROSTER_STATUS_MISMATCH:${rosterDay.employeeId}:${rosterDay.date}`,
                {
                    code: "ROSTER_STATUS_MISMATCH",
                    message: "Working roster day has no assignments",
                    employeeId: rosterDay.employeeId,
                    date: rosterDay.date
                }
            );
        }
        if (rosterDay.dayStatus !== "WORKING"
            && rosterDay.dayStatus !== "UNASSIGNED"
            && hasAssignments) {
            validationViolationMap.set(
                `ROSTER_STATUS_MISMATCH:${rosterDay.employeeId}:${rosterDay.date}`,
                {
                    code: "ROSTER_STATUS_MISMATCH",
                    message: "Non-working roster day contains assignments",
                    employeeId: rosterDay.employeeId,
                    date: rosterDay.date
                }
            );
        }
    }
    for (const violation of violations) {
        void violation;
    }
    violations.push(...validationViolationMap.values());
    metrics.hardConstraintViolationCount = violations.length;

    const allRequiredFilled =
        unfilledDemands.length === 0
        && metrics.unfilledStaffingSlots === 0;
    let generationStatus: "COMPLETE_COVERAGE"
        | "PARTIAL_COVERAGE"
        | "INVALID_RESULT"
        | "INTERRUPTED";
    if (interrupted) generationStatus = "INTERRUPTED";
    else if (violations.length > 0) generationStatus = "INVALID_RESULT";
    else if (allRequiredFilled) generationStatus = "COMPLETE_COVERAGE";
    else generationStatus = "PARTIAL_COVERAGE";

    return {
        month: preparedContext.context.month,
        year: preparedContext.context.year,
        generationMethod: "GREEDY",
        generationStatus,
        rosterDays,
        assignments: allAssignments,
        unfilledDemand: unfilledDemands,
        unfilledDemands,
        warnings,
        validationSummary: {
            isValid: violations.length === 0,
            violations,
            unknownBoundaryCompliant:
                !preparedContext.context.boundaryContext.missingPreviousHistory
                && !preparedContext.context.boundaryContext.missingFollowingBoundary
        },
        metrics,
        employeeWorkloadMetrics,
        restPlanningMetrics: restPlan.metrics,
        decisionTraces: config.collectDecisionTrace
            ? decisionTraces
            : undefined
    };
}
