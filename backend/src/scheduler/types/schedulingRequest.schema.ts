import { z } from "zod";

export const schedulingRequestSchema = z.object({
    month: z.number().int().min(1).max(12),
    year: z.number().int().min(2000).max(2100),
    generatedBy: z.number().int().positive().optional(),
    name: z.string().trim().min(2).max(150).optional()
}).strict();
