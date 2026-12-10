import type { GreedySchedulerConfig } from "../types/scoring.types.js";

export const DEFAULT_GREEDY_CONFIG: GreedySchedulerConfig = {
    primaryAllocationWeight: 40,
    skillWeight: 20,
    continuityWeight: 15,
    fairnessWeight: 15,
    weeklyOffPreferenceWeight: 10,
    maximumAssignmentAttempts: 50000,
    maximumSchedulingIterations: 100000,
    collectDecisionTrace: false,
    maximumDiagnosticTraceEntries: 500
};

export function validateGreedyConfig(
    config: GreedySchedulerConfig
): GreedySchedulerConfig {
    const weights = [
        config.primaryAllocationWeight,
        config.skillWeight,
        config.continuityWeight,
        config.fairnessWeight,
        config.weeklyOffPreferenceWeight
    ];
    if (weights.some(weight =>
        !Number.isFinite(weight) || weight < 0
    )) {
        throw new Error("Greedy scheduler weights must be finite and nonnegative");
    }
    if (weights.every(weight => weight === 0)) {
        throw new Error("Greedy scheduler must have a positive total weight");
    }
    if (!Number.isInteger(config.maximumAssignmentAttempts)
        || config.maximumAssignmentAttempts <= 0
        || !Number.isInteger(config.maximumSchedulingIterations)
        || config.maximumSchedulingIterations <= 0
        || !Number.isInteger(config.maximumDiagnosticTraceEntries)
        || config.maximumDiagnosticTraceEntries < 0) {
        throw new Error("Greedy scheduler limits must be positive integers");
    }
    return { ...config };
}
