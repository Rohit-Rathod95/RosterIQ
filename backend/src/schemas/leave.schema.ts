import { z } from "zod";
import { isValidDateString } from "../utils/date.js";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(isValidDateString, "Invalid calendar date");
const optionalBoolean = z.enum(["true", "false"]).transform(value => value === "true");

export const leaveIdSchema = z.object({
    id: z.string().regex(/^[1-9]\d*$/, "Leave ID must be positive").transform(Number)
});
export const createLeaveSchema = z.object({
    employeeId: z.number().int().positive(),
    startDate: dateSchema,
    endDate: dateSchema,
    leaveType: z.enum(["CASUAL_LEAVE", "SICK_LEAVE", "EARNED_LEAVE", "COMP_OFF", "OTHER"]),
    reason: z.string().max(1000).nullable().optional()
}).strict().refine(value => value.endDate >= value.startDate, {
    message: "endDate must be on or after startDate"
});
export const updateLeaveSchema = z.object({
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    leaveType: z.enum(["CASUAL_LEAVE", "SICK_LEAVE", "EARNED_LEAVE", "COMP_OFF", "OTHER"]).optional(),
    reason: z.string().max(1000).nullable().optional()
}).strict().refine(value => Object.keys(value).length > 0, {
    message: "At least one field must be supplied"
});
export const leaveListQuerySchema = z.object({
    employeeId: z.coerce.number().int().positive().optional(),
    podId: z.coerce.number().int().positive().optional(),
    leaveType: z.enum(["CASUAL_LEAVE", "SICK_LEAVE", "EARNED_LEAVE", "COMP_OFF", "OTHER"]).optional(),
    status: z.enum(["PENDING", "APPROVED", "REJECTED", "CANCELLED"]).optional(),
    fromDate: dateSchema.optional(),
    toDate: dateSchema.optional(),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20)
}).refine(value => !value.fromDate || !value.toDate || value.fromDate <= value.toDate, {
    message: "fromDate must be on or before toDate"
});
export const availabilityQuerySchema = z.object({
    date: dateSchema
});
