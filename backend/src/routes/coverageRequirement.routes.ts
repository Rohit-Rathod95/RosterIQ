import { Router } from "express";
import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";
import { validate } from "../middleware/validate.js";
import { coverageIdSchema, updateCoverageRequirementSchema } from "../schemas/coverageRequirement.schema.js";
import { deleteCoverageRequirement, updateCoverageRequirement } from "../controllers/coverageRequirement.controller.js";
const router=Router();
function params(schema:ZodType){return(req:Request,res:Response,next:NextFunction)=>{const r=schema.safeParse(req.params);if(!r.success){res.status(400).json({success:false,message:"Validation failed",errors:r.error.issues});return;}req.validatedParams=r.data;next();};}
router.patch("/:id",params(coverageIdSchema),validate(updateCoverageRequirementSchema),updateCoverageRequirement);
router.delete("/:id",params(coverageIdSchema),deleteCoverageRequirement);
export default router;
