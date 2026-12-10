import { Router } from "express";
import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";

import {
    createBrand, deactivateBrand, getBrand, getBrandEmployees, listBrands, updateBrand
} from "../controllers/brand.controller.js";
import {
    createBrandProcess, listBrandProcesses
} from "../controllers/brandProcess.controller.js";
import { validate } from "../middleware/validate.js";
import {
    brandEmployeeQuerySchema, brandIdSchema, brandListQuerySchema,
    createBrandSchema, updateBrandSchema
} from "../schemas/brand.schema.js";
import {
    brandProcessListQuerySchema, createBrandProcessSchema
} from "../schemas/brandProcess.schema.js";

const router = Router();

function validateParams(schema: ZodType) {
    return (req: Request, res: Response, next: NextFunction): void => {
        const result = schema.safeParse(req.params);
        if (!result.success) {
            res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: result.error.issues.map(issue => ({
                    field: issue.path.join("."), message: issue.message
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
                    field: issue.path.join("."), message: issue.message
                }))
            });
            return;
        }
        req.validatedQuery = result.data;
        next();
    };
}

router.get("/", validateQuery(brandListQuerySchema), listBrands);
router.get("/:id", validateParams(brandIdSchema), getBrand);
router.post("/", validate(createBrandSchema), createBrand);
router.patch("/:id", validateParams(brandIdSchema), validate(updateBrandSchema), updateBrand);
router.delete("/:id", validateParams(brandIdSchema), deactivateBrand);
router.get(
    "/:id/employees",
    validateParams(brandIdSchema),
    validateQuery(brandEmployeeQuerySchema),
    getBrandEmployees
);
router.get(
    "/:id/processes",
    validateParams(brandIdSchema),
    validateQuery(brandProcessListQuerySchema),
    listBrandProcesses
);
router.post(
    "/:id/processes",
    validateParams(brandIdSchema),
    validate(createBrandProcessSchema),
    createBrandProcess
);

export default router;
