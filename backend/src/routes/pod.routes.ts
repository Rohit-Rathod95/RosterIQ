import { Router } from "express";
import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";

import {
    createPod,
    deactivatePod,
    getPod,
    getPodBrands,
    getPodEmployees,
    listPods,
    updatePod
} from "../controllers/pod.controller.js";
import { validate } from "../middleware/validate.js";
import {
    createPodSchema,
    podDependencyQuerySchema,
    podIdSchema,
    podListQuerySchema,
    updatePodSchema
} from "../schemas/pod.schema.js";

const router = Router();

function validateParams(schema: ZodType) {
    return (req: Request, res: Response, next: NextFunction): void => {
        const result = schema.safeParse(req.params);
        if (!result.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: result.error.issues.map(issue => ({
                    field: issue.path.join("."),
                    message: issue.message
                }))
            });
            return;
        }
        req.validatedParams = result.data;
        next();
    };
}

function validateQuery(schema: ZodType) {
    return (req: Request, res: Response, next: NextFunction): void => {
        const result = schema.safeParse(req.query);
        if (!result.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: result.error.issues.map(issue => ({
                    field: issue.path.join("."),
                    message: issue.message
                }))
            });
            return;
        }
        req.validatedQuery = result.data;
        next();
    };
}

router.get("/", validateQuery(podListQuerySchema), listPods);
router.get("/:id", validateParams(podIdSchema), getPod);
router.post("/", validate(createPodSchema), createPod);
router.patch("/:id", validateParams(podIdSchema), validate(updatePodSchema), updatePod);
router.delete("/:id", validateParams(podIdSchema), deactivatePod);
router.get(
    "/:id/employees",
    validateParams(podIdSchema),
    validateQuery(podDependencyQuerySchema),
    getPodEmployees
);
router.get(
    "/:id/brands",
    validateParams(podIdSchema),
    validateQuery(podDependencyQuerySchema),
    getPodBrands
);

export default router;
