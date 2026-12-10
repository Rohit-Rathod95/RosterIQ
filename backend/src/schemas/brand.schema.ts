import { z } from "zod";

export const operatingCalendars = [
    "ALL_DAYS",
    "EXCLUDE_HOLIDAYS",
    "EXCLUDE_SUNDAYS_HOLIDAYS"
] as const;

const optionalBoolean = z.enum(["true", "false"]).transform(value => value === "true");

export const brandIdSchema = z.object({
    id: z.string().regex(/^[1-9]\d*$/, "Brand ID must be a positive integer").transform(Number)
});

export const createBrandSchema = z.object({
    name: z.string().trim().min(2).max(150),
    description: z.string().max(1000).nullable().optional(),
    podId: z.number().int().positive(),
    operatingCalendar: z.enum(operatingCalendars).default("ALL_DAYS"),
    priority: z.number().int().min(1).max(5).default(3)
}).strict();

export const updateBrandSchema = z.object({
    name: z.string().trim().min(2).max(150).optional(),
    description: z.string().max(1000).nullable().optional(),
    podId: z.number().int().positive().optional(),
    operatingCalendar: z.enum(operatingCalendars).optional(),
    priority: z.number().int().min(1).max(5).optional()
}).strict().refine(value => Object.keys(value).length > 0, {
    message: "At least one field must be supplied"
});

export const brandListQuerySchema = z.object({
    search: z.string().trim().max(100).optional(),
    podId: z.coerce.number().int().positive().optional(),
    operatingCalendar: z.enum(operatingCalendars).optional(),
    priority: z.coerce.number().int().min(1).max(5).optional(),
    isActive: optionalBoolean.optional().default(true),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20)
});

export const brandEmployeeQuerySchema = z.object({
    allocationType: z.enum(["PRIMARY", "BACKUP"]).optional(),
    employeeIsActive: optionalBoolean.optional(),
    allocationIsActive: optionalBoolean.optional()
});
