import { AppError } from "../utils/AppError.js";
import { transaction } from "../utils/database.js";
import * as processRepository from "../repositories/process.repository.js";
import type {
    CreateProcessInput,
    PaginatedProcessResponse,
    ProcessListFilters,
    ProcessSummary,
    UpdateProcessInput
} from "../types/process.types.js";

function ensureProcess<T>(value: T | null): T {
    if (!value) throw new AppError("Process not found", 404);
    return value;
}

function duplicate(error: unknown): boolean {
    return typeof error === "object" && error !== null
        && "code" in error && error.code === "23505";
}

export async function listProcesses(filters: ProcessListFilters): Promise<PaginatedProcessResponse> {
    const [processes, total] = await Promise.all([
        processRepository.findAllProcesses(filters),
        processRepository.countProcesses(filters)
    ]);
    return {
        processes,
        pagination: {
            page: filters.page,
            limit: filters.limit,
            total,
            totalPages: Math.ceil(total / filters.limit)
        }
    };
}

export async function getProcess(id: number): Promise<ProcessSummary> {
    return ensureProcess(await processRepository.findProcessById(id));
}

export async function createProcess(input: CreateProcessInput): Promise<ProcessSummary> {
    return transaction(async (client) => {
        try {
            return ensureProcess(await processRepository.createProcess(input, client));
        } catch (error) {
            if (duplicate(error)) throw new AppError("Process code already exists", 409);
            throw error;
        }
    });
}

export async function updateProcess(id: number, input: UpdateProcessInput): Promise<ProcessSummary> {
    return transaction(async (client) => {
        ensureProcess(await processRepository.findProcessById(id, client));
        try {
            return ensureProcess(await processRepository.updateProcess(id, input, client));
        } catch (error) {
            if (duplicate(error)) throw new AppError("Process code already exists", 409);
            throw error;
        }
    });
}

export async function deactivateProcess(id: number): Promise<ProcessSummary> {
    return transaction(async (client) => {
        const locked = await processRepository.lockProcess(id, client);
        if (!locked) throw new AppError("Process not found", 404);
        if (!locked.isActive) {
            return ensureProcess(await processRepository.findProcessById(id, client));
        }
        const dependencies = await processRepository.countProcessDependencies(id, client);
        const blockers: string[] = [];
        if (dependencies.brandProcessCount > 0) {
            blockers.push(`${dependencies.brandProcessCount} active brand-process configuration(s)`);
        }
        if (dependencies.allocationCount > 0) {
            blockers.push(`${dependencies.allocationCount} active employee allocation(s)`);
        }
        if (dependencies.publishedAssignmentCount > 0) {
            blockers.push(`${dependencies.publishedAssignmentCount} current or future published roster assignment(s)`);
        }
        if (blockers.length) {
            throw new AppError(`Cannot deactivate process because it has ${blockers.join(" and ")}`, 409);
        }
        return ensureProcess(await processRepository.deactivateProcess(id, client));
    });
}
