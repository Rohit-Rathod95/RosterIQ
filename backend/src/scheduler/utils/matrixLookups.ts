import type {
    AvailabilityMatrix,
    CandidateMatrix,
    DailyDemand,
    DailyEmployeeAvailability,
    DailyCandidatePool,
    DemandMatrix
} from "../types/matrix.types.js";

export function getDemand(
    matrix: DemandMatrix,
    brandProcessId: number,
    date: string
): DailyDemand | undefined {
    return matrix.byBrandProcessAndDate.get(brandProcessId)?.get(date);
}

export function getDemandsForDate(
    matrix: DemandMatrix,
    date: string
): DailyDemand[] {
    return matrix.byDate.get(date) ?? [];
}

export function getEmployeeAvailability(
    matrix: AvailabilityMatrix,
    employeeId: number,
    date: string
): DailyEmployeeAvailability | undefined {
    return matrix.byEmployeeAndDate.get(employeeId)?.get(date);
}

export function getAvailableEmployeesForDate(
    matrix: AvailabilityMatrix,
    date: string
): number[] {
    return [...(matrix.availableByDate.get(date) ?? [])];
}

export function getCandidatePool(
    matrix: CandidateMatrix,
    brandProcessId: number,
    date: string
): DailyCandidatePool | undefined {
    return matrix.byBrandProcessAndDate.get(brandProcessId)?.get(date);
}

export function getCandidatePoolsForDate(
    matrix: CandidateMatrix,
    date: string
): DailyCandidatePool[] {
    return matrix.byDate.get(date) ?? [];
}
