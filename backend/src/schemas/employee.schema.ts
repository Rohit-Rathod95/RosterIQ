import { z } from "zod";

export const employeeRoles = ["EMPLOYEE", "POD_LEAD", "MANAGER"] as const;
export const allocationTypes = ["PRIMARY", "BACKUP"] as const;
export const leaveTypes = ["CASUAL_LEAVE", "SICK_LEAVE", "EARNED_LEAVE", "COMP_OFF", "OTHER"] as const;
export const leaveStatuses = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"] as const;

const positiveId = z.string()
    .regex(/^[1-9]\d*$/, "ID must be a positive integer")
    .transform(Number);

const optionalBoolean = z
    .enum(["true", "false"])
    .transform(value => value === "true");

const dateSchema = z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format")
    .refine((value) => {
        const [year, month, day] = value.split("-").map(Number);
        const date = new Date(Date.UTC(year, month - 1, day));
        return date.getUTCFullYear() === year
            && date.getUTCMonth() === month - 1
            && date.getUTCDate() === day;
    }, "Date must be a valid calendar date");

export const employeeIdSchema = z.object({
    id: positiveId
});

export const createEmployeeSchema = z.object({
    employeeCode: z.string().trim().min(1, "Employee code is required").max(20),
    fullName: z.string().trim().min(2).max(150),
    email: z.string().trim().email().max(255).transform(value => value.toLowerCase()),
    podId: z.number().int().positive(),
    role: z.enum(employeeRoles).default("EMPLOYEE"),
    dailyCapacityMinutes: z.number().int().positive().max(1440).default(480),
    weeklyRestDays: z.number().int().min(1).max(6).default(1),
    maxConsecutiveWorkDays: z.number().int().min(1).max(7).default(6)
}).strict();

export const updateEmployeeSchema = z.object({
    employeeCode: z.string().trim().min(1).max(20).optional(),
    fullName: z.string().trim().min(2).max(150).optional(),
    email: z.string().trim().email().max(255).transform(value => value.toLowerCase()).optional(),
    podId: z.number().int().positive().optional(),
    role: z.enum(employeeRoles).optional(),
    dailyCapacityMinutes: z.number().int().positive().max(1440).optional(),
    weeklyRestDays: z.number().int().min(1).max(6).optional(),
    maxConsecutiveWorkDays: z.number().int().min(1).max(7).optional()
}).strict().refine(
    value => Object.keys(value).length > 0,
    { message: "At least one field must be supplied" }
);

export const employeeListQuerySchema = z.object({
    search: z.string().trim().max(100).optional(),
    podId: z.coerce.number().int().positive().optional(),
    role: z.enum(employeeRoles).optional(),
    isActive: optionalBoolean.optional().default(true),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20)
});

export const employeeAllocationQuerySchema = z.object({
    allocationType: z.enum(allocationTypes).optional(),
    isActive: optionalBoolean.optional()
});

export const employeeLeaveQuerySchema = z.object({
    status: z.enum(leaveStatuses).optional(),
    leaveType: z.enum(leaveTypes).optional(),
    fromDate: dateSchema.optional(),
    toDate: dateSchema.optional()
}).refine(
    value => !value.fromDate || !value.toDate || value.fromDate <= value.toDate,
    { message: "fromDate must be on or before toDate", path: ["fromDate"] }
);
