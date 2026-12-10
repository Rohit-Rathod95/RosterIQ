import { z } from "zod";

const optionalBoolean = z.enum(["true", "false"]).transform(value => value === "true");

export const processIdSchema = z.object({
    id: z.string().regex(/^[1-9]\d*$/, "Process ID must be a positive integer").transform(Number)
});

export const createProcessSchema = z.object({
    code: z.string().trim().transform(value => value.toUpperCase())
        .pipe(z.string().regex(/^[A-Z0-9_-]{2,20}$/, "Code must contain 2-20 letters, numbers, underscores or hyphens")),
    name: z.string().trim().min(2).max(100),
    description: z.string().max(1000).nullable().optional()
}).strict();

export const updateProcessSchema = z.object({
    code: z.string().trim().transform(value => value.toUpperCase())
        .pipe(z.string().regex(/^[A-Z0-9_-]{2,20}$/)).optional(),
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().max(1000).nullable().optional()
}).strict().refine(value => Object.keys(value).length > 0, {
    message: "At least one field must be supplied"
});

export const processListQuerySchema = z.object({
    search: z.string().trim().max(100).optional(),
    isActive: optionalBoolean.optional().default(true),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20)
});
