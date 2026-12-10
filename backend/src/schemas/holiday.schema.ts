import { z } from "zod";
import { isValidDateString } from "../utils/date.js";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(isValidDateString, "Invalid calendar date");

export const holidayIdSchema = z.object({
    id: z.string().regex(/^[1-9]\d*$/, "Holiday ID must be positive").transform(Number)
});
export const createHolidaySchema = z.object({
    holidayDate: dateSchema,
    name: z.string().trim().min(2).max(150),
    description: z.string().max(1000).nullable().optional()
}).strict();
export const updateHolidaySchema = z.object({
    holidayDate: dateSchema.optional(),
    name: z.string().trim().min(2).max(150).optional(),
    description: z.string().max(1000).nullable().optional()
}).strict().refine(value => Object.keys(value).length > 0, {
    message: "At least one field must be supplied"
});
export const holidayListQuerySchema = z.object({
    year: z.coerce.number().int().min(2000).max(2100).optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
    fromDate: dateSchema.optional(),
    toDate: dateSchema.optional(),
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20)
}).refine(value => !value.fromDate || !value.toDate || value.fromDate <= value.toDate, {
    message: "fromDate must be on or before toDate"
});
