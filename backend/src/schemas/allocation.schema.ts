import { z } from "zod";

const optionalBoolean = z.enum(["true", "false"]).transform(value => value === "true");

export const allocationIdSchema = z.object({
    id: z.string().regex(/^[1-9]\d*$/, "Allocation ID must be a positive integer").transform(Number)
});

export const createAllocationSchema = z.object({
    employeeId: z.number().int().positive(),
    brandProcessId: z.number().int().positive(),
    allocationType: z.enum(["PRIMARY", "BACKUP"]).default("PRIMARY"),
    skillLevel: z.number().int().min(1).max(5).default(3)
}).strict();

export const updateAllocationSchema = z.object({
    allocationType: z.enum(["PRIMARY", "BACKUP"]).optional(),
    skillLevel: z.number().int().min(1).max(5).optional(),
    isActive: z.boolean().optional()
}).strict().refine(value => Object.keys(value).length > 0, {
    message: "At least one field must be supplied"
});

export const bulkCreateAllocationSchema = z.object({
    allocations: z.array(createAllocationSchema).min(1).max(100)
}).strict().superRefine((value, ctx) => {
    const pairs = new Set<string>();
    for (const allocation of value.allocations) {
        const pair = `${allocation.employeeId}:${allocation.brandProcessId}`;
        if (pairs.has(pair)) {
            ctx.addIssue({
                code: "custom",
                message: "Duplicate employee and brand-process pair in bulk request"
            });
        }
        pairs.add(pair);
    }
});

export const allocationListQuerySchema = z.object({
    employeeId: z.coerce.number().int().positive().optional(),
    brandId: z.coerce.number().int().positive().optional(),
    brandProcessId: z.coerce.number().int().positive().optional(),
    processId: z.coerce.number().int().positive().optional(),
    podId: z.coerce.number().int().positive().optional(),
    allocationType: z.enum(["PRIMARY", "BACKUP"]).optional(),
    skillLevel: z.coerce.number().int().min(1).max(5).optional(),
    isActive: optionalBoolean.optional().default(true),
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20)
});

export const brandProcessEmployeeQuerySchema = z.object({
    allocationType: z.enum(["PRIMARY", "BACKUP"]).optional(),
    employeeIsActive: optionalBoolean.optional(),
    allocationIsActive: optionalBoolean.optional()
});

export const eligibleEmployeeQuerySchema = z.object({
    allocationType: z.enum(["PRIMARY", "BACKUP"]).optional(),
    minSkillLevel: z.coerce.number().int().min(1).max(5).optional()
});
