import { AppError } from "../utils/AppError.js";
import { transaction } from "../utils/database.js";
import * as allocationRepository from "../repositories/allocation.repository.js";
import type {
    AllocatedEmployee,
    AllocationListFilters,
    BulkCreateAllocationInput,
    CreateAllocationInput,
    EligibleEmployeesResponse,
    EmployeeAllocation,
    PaginatedAllocationResponse,
    UpdateAllocationInput
} from "../types/allocation.types.js";

function ensureAllocation<T>(value: T | null): T {
    if (!value) throw new AppError("Allocation not found", 404);
    return value;
}

function duplicateError(error: unknown): boolean {
    return typeof error === "object" && error !== null
        && "code" in error && error.code === "23505";
}

async function validateActiveParents(
    employeeId: number,
    brandProcessId: number,
    client: Parameters<typeof allocationRepository.validateAllocationParents>[2]
): Promise<void> {
    const parents = await allocationRepository.validateAllocationParents(
        employeeId,
        brandProcessId,
        client
    );
    if (!parents.employeeActive) throw new AppError("Employee not found or inactive", 409);
    if (!parents.employeePodActive) throw new AppError("Employee home POD is inactive", 409);
    if (!parents.brandProcessActive) throw new AppError("Brand-process configuration is inactive", 409);
    if (!parents.brandActive) throw new AppError("Parent brand is inactive", 409);
    if (!parents.brandPodActive) throw new AppError("Parent brand POD is inactive", 409);
    if (!parents.processActive) throw new AppError("Parent process is inactive", 409);
}

export async function listAllocations(
    filters: AllocationListFilters
): Promise<PaginatedAllocationResponse> {
    const [allocations, total] = await Promise.all([
        allocationRepository.findAllAllocations(filters),
        allocationRepository.countAllocations(filters)
    ]);
    return {
        allocations,
        pagination: {
            page: filters.page,
            limit: filters.limit,
            total,
            totalPages: Math.ceil(total / filters.limit)
        }
    };
}

export async function getAllocation(id: number): Promise<EmployeeAllocation> {
    return ensureAllocation(await allocationRepository.findAllocationById(id));
}

export async function createAllocation(
    input: CreateAllocationInput
): Promise<EmployeeAllocation> {
    return transaction(async (client) => {
        await validateActiveParents(input.employeeId, input.brandProcessId, client);
        const existing =
            await allocationRepository.findAllocationByEmployeeAndBrandProcess(
                input.employeeId,
                input.brandProcessId,
                client
            );
        if (existing) {
            throw new AppError(
                existing.isActive
                    ? "Employee allocation already exists"
                    : "An inactive allocation already exists; reactivate it through the PATCH endpoint",
                409
            );
        }
        try {
            return ensureAllocation(
                await allocationRepository.createAllocation(input, client)
            );
        } catch (error) {
            if (duplicateError(error)) {
                throw new AppError("Employee allocation already exists", 409);
            }
            throw error;
        }
    });
}

export async function createBulkAllocations(
    input: BulkCreateAllocationInput
): Promise<{ allocations: EmployeeAllocation[]; createdCount: number }> {
    return transaction(async (client) => {
        const employeeIds = [...new Set(input.allocations.map(item => item.employeeId))].sort((a, b) => a - b);
        const brandProcessIds = [...new Set(input.allocations.map(item => item.brandProcessId))].sort((a, b) => a - b);
        await allocationRepository.lockEmployeesAndBrandProcesses(
            employeeIds,
            brandProcessIds,
            client
        );

        for (const allocation of input.allocations) {
            await validateActiveParents(
                allocation.employeeId,
                allocation.brandProcessId,
                client
            );
            const existing =
                await allocationRepository.findAllocationByEmployeeAndBrandProcess(
                    allocation.employeeId,
                    allocation.brandProcessId,
                    client
                );
            if (existing) {
                throw new AppError(
                    existing.isActive
                        ? "An employee allocation already exists"
                        : "An inactive allocation already exists and must be reactivated through PATCH",
                    409
                );
            }
        }

        try {
            const allocations =
                await allocationRepository.createBulkAllocations(input.allocations, client);
            return { allocations, createdCount: allocations.length };
        } catch (error) {
            if (duplicateError(error)) {
                throw new AppError("Bulk allocation contains an existing or duplicate allocation", 409);
            }
            throw error;
        }
    });
}

export async function updateAllocation(
    id: number,
    input: UpdateAllocationInput
): Promise<EmployeeAllocation> {
    return transaction(async (client) => {
        const existing = await allocationRepository.lockAllocation(id, client);
        if (!existing) throw new AppError("Allocation not found", 404);

        if (input.isActive === false) {
            const count =
                await allocationRepository.findPublishedAssignmentDependencies(id, client);
            if (count > 0) {
                throw new AppError(
                    `Cannot deactivate allocation because ${count} current or future published roster assignment(s) depend on it`,
                    409
                );
            }
        }

        if (input.isActive === true && !existing.isActive) {
            await validateActiveParents(
                existing.employeeId,
                existing.brandProcessId,
                client
            );
        }

        if (input.allocationType !== undefined
            && input.allocationType !== existing.allocationType) {
            const count =
                await allocationRepository.findPublishedAssignmentDependencies(id, client);
            if (count > 0) {
                throw new AppError(
                    "Cannot change allocation type while current or future published roster assignments depend on this allocation",
                    409
                );
            }
        }

        return ensureAllocation(
            await allocationRepository.updateAllocation(id, input, client)
        );
    });
}

export async function deactivateAllocation(id: number): Promise<EmployeeAllocation> {
    return transaction(async (client) => {
        const existing = await allocationRepository.lockAllocation(id, client);
        if (!existing) throw new AppError("Allocation not found", 404);
        if (!existing.isActive) return existing;

        const count =
            await allocationRepository.findPublishedAssignmentDependencies(id, client);
        if (count > 0) {
            throw new AppError(
                `Cannot deactivate allocation because ${count} current or future published roster assignment(s) depend on it`,
                409
            );
        }
        return ensureAllocation(
            await allocationRepository.updateAllocation(id, { isActive: false }, client)
        );
    });
}

export async function getBrandProcessEmployees(
    brandProcessId: number,
    filters: {
        allocationType?: "PRIMARY" | "BACKUP";
        employeeIsActive?: boolean;
        allocationIsActive?: boolean;
    }
): Promise<AllocatedEmployee[]> {
    const exists =
        await allocationRepository.findBrandProcessExists(brandProcessId);
    if (!exists) throw new AppError("Brand-process configuration not found", 404);
    return allocationRepository.findBrandProcessEmployees(brandProcessId, filters);
}

export async function getEligibleEmployees(
    brandProcessId: number,
    allocationType?: "PRIMARY" | "BACKUP",
    minSkillLevel?: number
): Promise<EligibleEmployeesResponse> {
    const exists =
        await allocationRepository.findBrandProcessExists(brandProcessId);
    if (!exists) throw new AppError("Brand-process configuration not found", 404);
    const result = await allocationRepository.findEligibleEmployees(
        brandProcessId,
        allocationType,
        minSkillLevel
    );
    if (result.requiredStaff === 0
        && result.workloadMinutes === 0
        && result.candidates.length === 0) {
        // A separate brand-process existence check is performed below by metadata.
    }
    const primaryCandidates = result.candidates.filter(item => item.allocationType === "PRIMARY");
    const backupCandidates = result.candidates.filter(item => item.allocationType === "BACKUP");
    const totalEligibleEmployees = new Set(
        result.candidates.map(item => item.employeeId)
    ).size;
    return {
        brandProcessId,
        requiredStaff: result.requiredStaff,
        workloadMinutes: result.workloadMinutes,
        primaryCandidates,
        backupCandidates,
        totalEligibleEmployees,
        potentialStaffingShortage: Math.max(
            0,
            result.requiredStaff - totalEligibleEmployees
        )
    };
}
