import type {
    Request,
    Response,
    NextFunction
} from "express";

import { AppError } from "../utils/AppError.js";
import { ZodError } from "zod";

export function errorHandler(
    error: unknown,
    req: Request,
    res: Response,
    next: NextFunction
): void {

    if (res.headersSent) {
        next(error);
        return;
    }

    if (error instanceof AppError) {

        res.status(error.statusCode).json({
            success: false,
            message: error.message,
            errors: error.errors
        });

        return;
    }

    if (error instanceof ZodError) {

        res.status(400).json({
            success: false,
            message: "Validation failed",
            errors: error.issues.map(issue => ({
                field: issue.path.join("."),
                message: issue.message
            }))
        });

        return;
    }

    const dbError = error as {
        code?: string;
        message?: string;
    } | null;

    switch (dbError?.code) {

        case "23505":
            res.status(409).json({
                success: false,
                message: "Record already exists"
            });
            return;

        case "23503":
            res.status(409).json({
                success: false,
                message: "Related record constraint violation"
            });
            return;

        case "23514":
            res.status(400).json({
                success: false,
                message: "Database constraint violation"
            });
            return;

        case "22P02":
            res.status(400).json({
                success: false,
                message: "Invalid data format"
            });
            return;
    }

    console.error("Unhandled error:", error);

    res.status(500).json({
        success: false,
        message: "Internal server error"
    });
}