import { AppError } from "../utils/AppError.js";
import { transaction } from "../utils/database.js";
import * as weeklyOffRepository from "../repositories/weeklyOff.repository.js";
import type { CreateWeeklyOffInput, EmployeeWeeklyOff, UpdateWeeklyOffInput } from "../types/weeklyOff.types.js";

function ensure<T>(value: T | null): T { if (!value) throw new AppError("Weekly-off record not found", 404); return value; }

export async function getEmployeeWeeklyOffs(employeeId: number): Promise<EmployeeWeeklyOff[]> {
    return weeklyOffRepository.findEmployeeWeeklyOffs(employeeId);
}
export async function createWeeklyOff(employeeId: number, input: CreateWeeklyOffInput): Promise<EmployeeWeeklyOff> {
    return transaction(async client => {
        const employee = await client.query<{ is_active: boolean }>(`
            SELECT is_active FROM rosteriq.employees WHERE id = $1 FOR UPDATE
        `, [employeeId]);
        if (!employee.rows[0]) throw new AppError("Employee not found", 404);
        if (!employee.rows[0].is_active) throw new AppError("Employee is inactive", 409);
        const duplicate = await weeklyOffRepository.findDuplicateWeeklyOff(employeeId, input.dayOfWeek, undefined, client);
        if (duplicate) throw new AppError(
            duplicate.isActive
                ? "Weekly-off record already exists for this employee and weekday"
                : "An inactive weekly-off record exists; reactivate it through the PATCH endpoint",
            409
        );
        return ensure(await weeklyOffRepository.createWeeklyOff(employeeId, input, client));
    });
}
export async function updateWeeklyOff(id: number, input: UpdateWeeklyOffInput): Promise<EmployeeWeeklyOff> {
    return transaction(async client => {
        const existing = await weeklyOffRepository.lockWeeklyOff(id, client);
        if (!existing) throw new AppError("Weekly-off record not found", 404);
        const dayOfWeek = input.dayOfWeek ?? existing.dayOfWeek;
        const duplicate = await weeklyOffRepository.findDuplicateWeeklyOff(existing.employeeId, dayOfWeek, id, client);
        if (duplicate) throw new AppError("Weekly-off record already exists for this employee and weekday", 409);
        const nextType = input.offType ?? existing.offType;
        if (nextType === "FIXED" && input.isActive !== false) {
            const result = await client.query<{ count: string | number }>(`
                SELECT COUNT(DISTINCT ra.id) AS count
                FROM rosteriq.roster_assignments ra
                JOIN rosteriq.roster_days rd ON rd.id = ra.roster_day_id
                JOIN rosteriq.rosters r ON r.id = rd.roster_id
                WHERE rd.employee_id = $1
                  AND r.status = 'PUBLISHED'
                  AND rd.roster_date >= CURRENT_DATE
                  AND EXTRACT(DOW FROM rd.roster_date) = $2
            `, [existing.employeeId, dayOfWeek]);
            if (Number(result.rows[0]?.count ?? 0) > 0) {
                throw new AppError("Cannot add or change a fixed weekly off because published roster assignments exist on that weekday", 409);
            }
        }
        return ensure(await weeklyOffRepository.updateWeeklyOff(id, input, client));
    });
}
export async function deactivateWeeklyOff(id: number): Promise<EmployeeWeeklyOff> {
    return transaction(async client => {
        const existing = await weeklyOffRepository.lockWeeklyOff(id, client);
        if (!existing) throw new AppError("Weekly-off record not found", 404);
        if (!existing.isActive) return existing;
        return ensure(await weeklyOffRepository.updateWeeklyOff(id, { isActive: false }, client));
    });
}
