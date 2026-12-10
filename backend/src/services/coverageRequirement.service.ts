import { AppError } from "../utils/AppError.js";
import { transaction } from "../utils/database.js";
import * as coverageRepository from "../repositories/coverageRequirement.repository.js";
import type { CoverageRequirement, CreateCoverageRequirementInput, UpdateCoverageRequirementInput } from "../types/coverageRequirement.types.js";

function ensure<T>(value: T | null): T { if (!value) throw new AppError("Coverage requirement not found", 404); return value; }

export async function listCoverageRequirements(brandProcessId: number): Promise<CoverageRequirement[]> {
    return transaction(async client => {
        const parent = await coverageRepository.lockBrandProcess(brandProcessId, client);
        if (!parent) throw new AppError("Brand-process configuration not found", 404);
        return coverageRepository.findCoverageRequirements(brandProcessId);
    });
}
export async function createCoverageRequirement(brandProcessId: number, input: CreateCoverageRequirementInput): Promise<CoverageRequirement> {
    if ((input.dayOfWeek !== undefined) === (input.specificDate !== undefined)) {
        throw new AppError("Exactly one of dayOfWeek or specificDate must be provided", 400);
    }
    return transaction(async client => {
        const parent = await coverageRepository.lockBrandProcess(brandProcessId, client);
        if (!parent) throw new AppError("Brand-process configuration not found", 404);
        if (!parent.isActive) throw new AppError("Brand-process configuration is inactive", 409);
        if (!parent.brandActive) throw new AppError("Parent brand is inactive", 409);
        if (!parent.processActive) throw new AppError("Parent process is inactive", 409);
        if (input.workloadMinutes != null
            && parent.windowStart && parent.windowEnd) {
            const seconds = (time: string) => {
                const [h, m, s = 0] = time.split(":").map(Number);
                return h * 3600 + m * 60 + s;
            };
            const duration = (seconds(parent.windowEnd) - seconds(parent.windowStart)) / 60;
            if (duration <= 0 || input.workloadMinutes > duration) {
                throw new AppError("Workload minutes must fit within the configured time window", 400);
            }
        }
        if (await coverageRepository.findDuplicateCoverage(
            brandProcessId,
            input.dayOfWeek,
            input.specificDate,
            undefined,
            client
        )) throw new AppError("Coverage override already exists for this target", 409);
        try { return ensure(await coverageRepository.createCoverage(brandProcessId, input, client)); }
        catch (error) {
            if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
                throw new AppError("Coverage override already exists for this target", 409);
            }
            throw error;
        }
    });
}

export async function updateCoverageRequirement(id: number, input: UpdateCoverageRequirementInput): Promise<CoverageRequirement> {
    return transaction(async client => {
        const existing = await coverageRepository.findCoverageById(id, client);
        if (!existing) throw new AppError("Coverage requirement not found", 404);
        const parent = await coverageRepository.lockBrandProcess(existing.brandProcessId, client);
        if (!parent) throw new AppError("Brand-process configuration not found", 404);
        if (!parent.isActive || !parent.brandActive || !parent.processActive) {
            throw new AppError("Coverage requirement's parent entities must be active", 409);
        }

        const dayOfWeek = input.dayOfWeek !== undefined
            ? input.dayOfWeek
            : (input.specificDate !== undefined ? null : existing.dayOfWeek);
        const specificDate = input.specificDate !== undefined
            ? input.specificDate
            : (input.dayOfWeek !== undefined ? null : existing.specificDate);
        if ((dayOfWeek !== null) === (specificDate !== null)) {
            throw new AppError("Final coverage override must target exactly one of dayOfWeek or specificDate", 400);
        }
        const minStaff = input.minStaff ?? existing.minStaff;
        const workloadMinutes = input.workloadMinutes !== undefined
            ? input.workloadMinutes
            : existing.workloadMinutes;
        if (workloadMinutes != null && parent.windowStart && parent.windowEnd) {
            const seconds = (time: string) => {
                const [h, m, s = 0] = time.split(":").map(Number);
                return h * 3600 + m * 60 + s;
            };
            if (workloadMinutes > (seconds(parent.windowEnd) - seconds(parent.windowStart)) / 60) {
                throw new AppError("Workload minutes must fit within the configured time window", 400);
            }
        }
        if (await coverageRepository.findDuplicateCoverage(
            existing.brandProcessId,
            dayOfWeek ?? undefined,
            specificDate ?? undefined,
            id,
            client
        )) throw new AppError("Coverage override already exists for this target", 409);

        const published = await client.query<{ count: string | number }>(`
            SELECT COUNT(DISTINCT r.id) AS count
            FROM rosteriq.rosters r
            JOIN rosteriq.roster_days rd ON rd.roster_id = r.id
            WHERE r.status = 'PUBLISHED'
              AND rd.roster_date >= CURRENT_DATE
              AND (
                $1::int IS NOT NULL AND EXTRACT(DOW FROM rd.roster_date) = $1
                OR $2::date IS NOT NULL AND rd.roster_date = $2::date
              )
        `, [dayOfWeek, specificDate]);
        if (Number(published.rows[0]?.count ?? 0) > 0) {
            throw new AppError("Coverage change affects published rosters; roster revalidation is required", 409);
        }
        const patch: UpdateCoverageRequirementInput = {
            dayOfWeek,
            specificDate,
            minStaff,
            workloadMinutes
        };
        return ensure(await coverageRepository.updateCoverage(id, patch, client));
    });
}
export async function deleteCoverageRequirement(id: number): Promise<void> {
    return transaction(async client => {
        const existing = await coverageRepository.findCoverageById(id, client);
        if (!existing) throw new AppError("Coverage requirement not found", 404);
        const parent = await coverageRepository.lockBrandProcess(existing.brandProcessId, client);
        if (!parent) throw new AppError("Brand-process configuration not found", 404);
        const published = await client.query<{ count: string | number }>(`
            SELECT COUNT(DISTINCT r.id) AS count
            FROM rosteriq.rosters r
            JOIN rosteriq.roster_days rd ON rd.roster_id = r.id
            WHERE r.status = 'PUBLISHED'
              AND rd.roster_date >= CURRENT_DATE
              AND (
                $1::int IS NOT NULL AND EXTRACT(DOW FROM rd.roster_date) = $1
                OR $2::date IS NOT NULL AND rd.roster_date = $2::date
              )
        `, [existing.dayOfWeek, existing.specificDate]);
        if (Number(published.rows[0]?.count ?? 0) > 0) {
            throw new AppError("Coverage deletion affects published rosters; roster revalidation is required", 409);
        }
        await coverageRepository.deleteCoverage(id, client);
    });
}
