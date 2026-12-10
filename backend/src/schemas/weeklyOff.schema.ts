import { z } from "zod";

const optionalBoolean = z.enum(["true", "false"]).transform(value => value === "true");

export const weeklyOffIdSchema = z.object({
    id: z.string().regex(/^[1-9]\d*$/, "Weekly-off ID must be positive").transform(Number)
});
export const createWeeklyOffSchema = z.object({
    dayOfWeek: z.number().int().min(0).max(6),
    offType: z.enum(["FIXED", "PREFERRED"]).default("PREFERRED")
}).strict();
export const updateWeeklyOffSchema = z.object({
    dayOfWeek: z.number().int().min(0).max(6).optional(),
    offType: z.enum(["FIXED", "PREFERRED"]).optional(),
    isActive: z.boolean().optional()
}).strict().refine(value => Object.keys(value).length > 0, {
    message: "At least one field must be supplied"
});
export const weeklyOffQuerySchema = z.object({
    isActive: optionalBoolean.optional()
});
