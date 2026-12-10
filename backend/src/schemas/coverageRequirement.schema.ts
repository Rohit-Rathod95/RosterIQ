import { z } from "zod";
import { isValidDateString } from "../utils/date.js";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(isValidDateString, "Invalid calendar date");

export const coverageIdSchema = z.object({
    id: z.string().regex(/^[1-9]\d*$/, "Coverage requirement ID must be positive").transform(Number)
});
const overrideFields = z.object({
    dayOfWeek: z.number().int().min(0).max(6).optional(),
    specificDate: dateSchema.optional(),
    minStaff: z.number().int().nonnegative(),
    workloadMinutes: z.number().int().positive().nullable().optional()
}).strict();
export const createCoverageRequirementSchema = overrideFields.refine(
    value => (value.dayOfWeek !== undefined) !== (value.specificDate !== undefined),
    { message: "Exactly one of dayOfWeek or specificDate must be provided" }
);
export const updateCoverageRequirementSchema = z.object({
    dayOfWeek: z.number().int().min(0).max(6).nullable().optional(),
    specificDate: dateSchema.nullable().optional(),
    minStaff: z.number().int().nonnegative().optional(),
    workloadMinutes: z.number().int().positive().nullable().optional()
}).strict().refine(value => Object.keys(value).length > 0, {
    message: "At least one field must be supplied"
});

export const demandQuerySchema = z.object({
    date: dateSchema
});
