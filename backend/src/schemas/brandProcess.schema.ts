import { z } from "zod";
import { operatingCalendars } from "./brand.schema.js";

const timePattern = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/;

const timeSchema = z.string()
    .regex(timePattern, "Time must use HH:mm or HH:mm:ss")
    .transform(value => value.length === 5 ? `${value}:00` : value)
    .nullable();

export const brandProcessIdSchema = z.object({
    id: z.string().regex(/^[1-9]\d*$/, "Brand-process ID must be a positive integer").transform(Number)
});

export const optionalBooleanSchema = z.enum(["true", "false"]).transform(value => value === "true");

export const createBrandProcessSchema = z.object({
    processId: z.number().int().positive(),
    minStaff: z.number().int().positive().default(1),
    workloadMinutes: z.number().int().positive().max(1440).default(120),
    operatingCalendar: z.enum(operatingCalendars).nullable().default(null),
    windowStart: timeSchema.optional().default(null),
    windowEnd: timeSchema.optional().default(null)
}).strict().superRefine((value, ctx) => validateWindow(value, ctx));

export const updateBrandProcessSchema = z.object({
    minStaff: z.number().int().positive().optional(),
    workloadMinutes: z.number().int().positive().max(1440).optional(),
    operatingCalendar: z.enum(operatingCalendars).nullable().optional(),
    windowStart: timeSchema.optional(),
    windowEnd: timeSchema.optional()
}).strict().refine(value => Object.keys(value).length > 0, {
    message: "At least one field must be supplied"
});

export const brandProcessListQuerySchema = z.object({
    isActive: optionalBooleanSchema.optional()
});

function validateWindow(
    value: { windowStart: string | null; windowEnd: string | null; workloadMinutes: number },
    ctx: z.RefinementCtx
): void {
    if ((value.windowStart === null) !== (value.windowEnd === null)) {
        ctx.addIssue({
            code: "custom",
            message: "Both time-window fields must be supplied or both must be null",
            path: ["windowStart"]
        });
        return;
    }
    if (value.windowStart && value.windowEnd) {
        const [sh, sm, ss = 0] = value.windowStart.split(":").map(Number);
        const [eh, em, es = 0] = value.windowEnd.split(":").map(Number);
        const start = sh * 3600 + sm * 60 + ss;
        const end = eh * 3600 + em * 60 + es;
        if (end <= start) {
            ctx.addIssue({ code: "custom", message: "End time must be later than start time", path: ["windowEnd"] });
        } else if (value.workloadMinutes > (end - start) / 60) {
            ctx.addIssue({ code: "custom", message: "Workload minutes must fit within the time window", path: ["workloadMinutes"] });
        }
    }
}
