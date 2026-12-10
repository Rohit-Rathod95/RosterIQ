import { AppError } from "../utils/AppError.js";
import { transaction } from "../utils/database.js";
import * as brandProcessRepository from "../repositories/brandProcess.repository.js";
import type {
    BrandProcess,
    CreateBrandProcessInput,
    UpdateBrandProcessInput
} from "../types/brandProcess.types.js";

function ensureBrandProcess(value: BrandProcess | null): BrandProcess {
    if (!value) throw new AppError("Brand-process configuration not found", 404);
    return value;
}

function seconds(time: string): number {
    const parts = time.split(":").map(Number);
    const hours = Number(parts[0] ?? 0);
    const minutes = Number(parts[1] ?? 0);
    const secondsPart = Number(parts[2] ?? 0);
    return hours * 3600 + minutes * 60 + secondsPart;
}

function validateWindow(
    windowStart: string | null,
    windowEnd: string | null,
    workloadMinutes: number
): void {
    if ((windowStart === null) !== (windowEnd === null)) {
        throw new AppError("Both time-window fields must be supplied or both must be null", 400);
    }
    if (windowStart !== null && windowEnd !== null) {
        if (seconds(windowEnd) <= seconds(windowStart)) {
            throw new AppError("End time must be later than start time", 400);
        }
        if (workloadMinutes > (seconds(windowEnd) - seconds(windowStart)) / 60) {
            throw new AppError("Workload minutes must fit within the time window", 400);
        }
    }
}

export async function listBrandProcesses(
    brandId: number,
    isActive?: boolean
): Promise<BrandProcess[]> {
    return transaction(async (client) => {
        const brand = await client.query<{ id: number }>(`
            SELECT id FROM rosteriq.brands WHERE id = $1
        `, [brandId]);
        if (!brand.rows[0]) throw new AppError("Brand not found", 404);
        return brandProcessRepository.findBrandProcesses(brandId, isActive);
    });
}

export async function createBrandProcess(
    brandId: number,
    input: CreateBrandProcessInput
): Promise<BrandProcess> {
    validateWindow(input.windowStart, input.windowEnd, input.workloadMinutes);
    return transaction(async (client) => {
        const parents = await brandProcessRepository.lockBrandAndProcess(
            brandId,
            input.processId,
            client
        );
        if (!parents.brand) throw new AppError("Brand not found", 404);
        if (!parents.brand.isActive) throw new AppError("Brand is inactive", 409);
        if (!parents.process) throw new AppError("Process not found", 404);
        if (!parents.process.isActive) throw new AppError("Process is inactive", 409);
        if (await brandProcessRepository.findDuplicateBrandProcess(brandId, input.processId, client)) {
            throw new AppError("Brand-process configuration already exists", 409);
        }
        return ensureBrandProcess(
            await brandProcessRepository.createBrandProcess(brandId, input, client)
        );
    });
}

export async function getBrandProcess(id: number): Promise<BrandProcess> {
    return ensureBrandProcess(await brandProcessRepository.findBrandProcessById(id));
}

export async function updateBrandProcess(
    id: number,
    input: UpdateBrandProcessInput
): Promise<BrandProcess> {
    return transaction(async (client) => {
        const existing = await brandProcessRepository.lockBrandProcess(id, client);
        if (!existing) throw new AppError("Brand-process configuration not found", 404);

        const merged = {
            minStaff: input.minStaff ?? existing.minStaff,
            workloadMinutes: input.workloadMinutes ?? existing.workloadMinutes,
            windowStart: input.windowStart !== undefined ? input.windowStart : existing.windowStart,
            windowEnd: input.windowEnd !== undefined ? input.windowEnd : existing.windowEnd
        };
        validateWindow(merged.windowStart, merged.windowEnd, merged.workloadMinutes);

        const dependencies =
            await brandProcessRepository.countBrandProcessDependencies(id, client);
        if (dependencies.publishedAssignmentCount > 0) {
            throw new AppError(
                "Cannot change a brand-process configuration while current or future published roster assignments depend on it. Roster repair is required",
                409
            );
        }

        return ensureBrandProcess(
            await brandProcessRepository.updateBrandProcess(id, input, client)
        );
    });
}

export async function deactivateBrandProcess(id: number): Promise<BrandProcess> {
    return transaction(async (client) => {
        const existing = await brandProcessRepository.lockBrandProcess(id, client);
        if (!existing) throw new AppError("Brand-process configuration not found", 404);
        if (!existing.isActive) return existing;

        const dependencies =
            await brandProcessRepository.countBrandProcessDependencies(id, client);
        const blockers: string[] = [];
        if (dependencies.allocationCount > 0) {
            blockers.push(`${dependencies.allocationCount} active employee allocation(s)`);
        }
        if (dependencies.publishedAssignmentCount > 0) {
            blockers.push(`${dependencies.publishedAssignmentCount} current or future published roster assignment(s)`);
        }
        if (blockers.length) {
            throw new AppError(
                `Cannot deactivate brand-process configuration because it has ${blockers.join(" and ")}`,
                409
            );
        }
        return ensureBrandProcess(
            await brandProcessRepository.deactivateBrandProcess(id, client)
        );
    });
}
