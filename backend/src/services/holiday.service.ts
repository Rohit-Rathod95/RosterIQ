import { AppError } from "../utils/AppError.js";
import { transaction } from "../utils/database.js";
import * as holidayRepository from "../repositories/holiday.repository.js";
import type { CreateHolidayInput, HolidayListFilters, PublicHoliday, UpdateHolidayInput } from "../types/holiday.types.js";

function ensure<T>(value: T | null): T { if (!value) throw new AppError("Holiday not found", 404); return value; }
function duplicate(error: unknown): boolean { return typeof error === "object" && error !== null && "code" in error && error.code === "23505"; }

export async function listHolidays(filters: HolidayListFilters) {
    const [holidays, total] = await Promise.all([
        holidayRepository.findAllHolidays(filters),
        holidayRepository.countHolidays(filters)
    ]);
    return { holidays, pagination: { page: filters.page, limit: filters.limit, total, totalPages: Math.ceil(total / filters.limit) } };
}
export async function getHoliday(id: number): Promise<PublicHoliday> {
    return ensure(await holidayRepository.findHolidayById(id));
}
export async function createHoliday(input: CreateHolidayInput): Promise<PublicHoliday> {
    return transaction(async client => {
        if (await holidayRepository.findHolidayByDate(input.holidayDate, client)) throw new AppError("Holiday date already exists", 409);
        try { return ensure(await holidayRepository.createHoliday(input, client)); }
        catch (error) { if (duplicate(error)) throw new AppError("Holiday date already exists", 409); throw error; }
    });
}
export async function updateHoliday(id: number, input: UpdateHolidayInput): Promise<PublicHoliday> {
    return transaction(async client => {
        const existing = await holidayRepository.findHolidayById(id, client);
        if (!existing) throw new AppError("Holiday not found", 404);
        if (input.holidayDate && input.holidayDate !== existing.holidayDate) {
            const dependencies = await holidayRepository.countPublishedRosterDependency(input.holidayDate, client);
            if (dependencies > 0) throw new AppError("Cannot move this holiday because published rosters depend on the date; roster revalidation is required", 409);
        }
        try { return ensure(await holidayRepository.updateHoliday(id, input, client)); }
        catch (error) { if (duplicate(error)) throw new AppError("Holiday date already exists", 409); throw error; }
    });
}
export async function deleteHoliday(id: number): Promise<void> {
    return transaction(async client => {
        const existing = await holidayRepository.findHolidayById(id, client);
        if (!existing) throw new AppError("Holiday not found", 404);
        const dependencies = await holidayRepository.countPublishedRosterDependency(existing.holidayDate, client);
        if (dependencies > 0) throw new AppError("Cannot delete this holiday because published rosters depend on the date; roster revalidation is required", 409);
        await holidayRepository.deleteHoliday(id, client);
    });
}
