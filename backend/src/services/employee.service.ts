import { AppError } from "../utils/AppError.js";
import { transaction } from "../utils/database.js";
import * as employeeRepository from "../repositories/employee.repository.js";
import type {
    CreateEmployeeInput,
    EmployeeAllocation,
    EmployeeAllocationFilters,
    EmployeeDetails,
    EmployeeLeave,
    EmployeeLeaveFilters,
    EmployeeListFilters,
    EmployeeSummary,
    EmployeeWeeklyOff,
    PaginatedEmployeeResponse,
    UpdateEmployeeInput
} from "../types/employee.types.js";

function ensureEmployeeExists<T>(employee: T | null): T {
    if (!employee) throw new AppError("Employee not found", 404);
    return employee;
}

function isDuplicateError(error: unknown): boolean {
    return typeof error === "object"
        && error !== null
        && "code" in error
        && error.code === "23505";
}

export async function listEmployees(
    filters: EmployeeListFilters
): Promise<PaginatedEmployeeResponse> {
    const [employees, total] = await Promise.all([
        employeeRepository.findAllEmployees(filters),
        employeeRepository.countEmployees(filters)
    ]);
    return {
        employees,
        pagination: {
            page: filters.page,
            limit: filters.limit,
            total,
            totalPages: Math.ceil(total / filters.limit)
        }
    };
}

export async function getEmployee(id: number): Promise<EmployeeDetails> {
    return ensureEmployeeExists(await employeeRepository.findEmployeeById(id));
}

export async function createEmployee(input: CreateEmployeeInput): Promise<EmployeeDetails> {
    return transaction(async (client) => {
        const pod = await employeeRepository.findActivePodForUpdate(input.podId, client);
        if (!pod) throw new AppError("POD not found or inactive", 409);

        const duplicate = await employeeRepository.findDuplicateEmployee(
            input.employeeCode,
            input.email,
            undefined,
            client
        );
        if (duplicate?.field === "employeeCode") {
            throw new AppError("Employee code already exists", 409);
        }
        if (duplicate?.field === "email") {
            throw new AppError("Employee email already exists", 409);
        }

        try {
            return ensureEmployeeExists(
                await employeeRepository.createEmployee(input, client)
            );
        } catch (error) {
            if (isDuplicateError(error)) {
                throw new AppError("Employee code or email already exists", 409);
            }
            throw error;
        }
    });
}

export async function updateEmployee(
    id: number,
    input: UpdateEmployeeInput
): Promise<EmployeeDetails> {
    return transaction(async (client) => {
        const existing = await employeeRepository.findEmployeeById(id, client);
        ensureEmployeeExists(existing);

        if (input.podId !== undefined) {
            const pod = await employeeRepository.findActivePodForUpdate(input.podId, client);
            if (!pod) throw new AppError("POD not found or inactive", 409);
        }

        if (input.employeeCode !== undefined || input.email !== undefined) {
            const duplicate = await employeeRepository.findDuplicateEmployee(
                input.employeeCode ?? existing!.employeeCode,
                input.email ?? existing!.email,
                id,
                client
            );
            if (duplicate?.field === "employeeCode") {
                throw new AppError("Employee code already exists", 409);
            }
            if (duplicate?.field === "email") {
                throw new AppError("Employee email already exists", 409);
            }
        }

        const changesSchedulingRules =
            input.dailyCapacityMinutes !== undefined
            || input.weeklyRestDays !== undefined
            || input.maxConsecutiveWorkDays !== undefined;
        if (changesSchedulingRules) {
            const dependencies =
                await employeeRepository.countActiveEmployeeDependencies(id, client);
            if (dependencies.publishedFutureAssignmentCount > 0) {
                throw new AppError(
                    "Cannot change capacity or rest rules while the employee has current or future assignments in published rosters",
                    409
                );
            }
        }

        try {
            return ensureEmployeeExists(
                await employeeRepository.updateEmployee(id, input, client)
            );
        } catch (error) {
            if (isDuplicateError(error)) {
                throw new AppError("Employee code or email already exists", 409);
            }
            throw error;
        }
    });
}

export async function deactivateEmployee(id: number): Promise<EmployeeDetails> {
    return transaction(async (client) => {
        const locked = await employeeRepository.lockEmployee(id, client);
        if (!locked) throw new AppError("Employee not found", 404);
        if (!locked.isActive) {
            return ensureEmployeeExists(
                await employeeRepository.findEmployeeById(id, client)
            );
        }

        const dependencies =
            await employeeRepository.countActiveEmployeeDependencies(id, client);
        const blockers: string[] = [];
        if (dependencies.allocationCount > 0) {
            blockers.push(`${dependencies.allocationCount} active allocation(s)`);
        }
        if (dependencies.publishedFutureAssignmentCount > 0) {
            blockers.push(
                `${dependencies.publishedFutureAssignmentCount} current or future published roster assignment(s)`
            );
        }
        if (blockers.length > 0) {
            throw new AppError(
                `Cannot deactivate employee because of ${blockers.join(" and ")}`,
                409
            );
        }

        return ensureEmployeeExists(
            await employeeRepository.deactivateEmployee(id, client)
        );
    });
}

export async function getEmployeeAllocations(
    id: number,
    filters: EmployeeAllocationFilters
): Promise<EmployeeAllocation[]> {
    ensureEmployeeExists(await employeeRepository.findEmployeeById(id));
    return employeeRepository.findEmployeeAllocations(id, filters);
}

export async function getEmployeeWeeklyOffs(
    id: number
): Promise<EmployeeWeeklyOff[]> {
    ensureEmployeeExists(await employeeRepository.findEmployeeById(id));
    return employeeRepository.findEmployeeWeeklyOffs(id);
}

export async function getEmployeeLeaves(
    id: number,
    filters: EmployeeLeaveFilters
): Promise<EmployeeLeave[]> {
    ensureEmployeeExists(await employeeRepository.findEmployeeById(id));
    return employeeRepository.findEmployeeLeaves(id, filters);
}
