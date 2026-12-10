import { z } from "zod";

const nameSchema = z
    .string()
    .trim()
    .min(2, "POD name must contain at least 2 characters")
    .max(100, "POD name must contain at most 100 characters");

const descriptionSchema = z
    .string()
    .max(1000, "POD description must contain at most 1000 characters")
    .nullable();

export const createPodSchema = z.object({
    name: nameSchema,
    description: descriptionSchema.optional()
}).strict();

export const updatePodSchema = z.object({
    name: nameSchema.optional(),
    description: descriptionSchema.optional()
}).strict().refine(
    (value) => Object.keys(value).length > 0,
    { message: "At least one field must be supplied" }
);

export const podIdSchema = z.object({
    id: z.string()
        .regex(/^[1-9]\d*$/, "POD ID must be a positive integer")
        .transform(Number)
});

const optionalBooleanSchema = z
    .enum(["true", "false"])
    .transform((value) => value === "true");

export const podListQuerySchema = z.object({
    search: z.string().trim().max(100, "Search must contain at most 100 characters").optional(),
    isActive: optionalBooleanSchema.optional().default(true),
    page: z.coerce.number().int().positive().default(1),
    limit: z.coerce.number().int().positive().max(100).default(20)
});

export const podDependencyQuerySchema = z.object({
    isActive: optionalBooleanSchema.optional()
});
