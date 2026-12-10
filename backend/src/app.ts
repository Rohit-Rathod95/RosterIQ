import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import dotenv from "dotenv";

import { query } from "./utils/database.js";
import { asyncHandler } from "./utils/asyncHandler.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { notFound } from "./middleware/notFound.js";
import podRoutes from "./routes/pod.routes.js";
import employeeRoutes from "./routes/employee.routes.js";
import brandRoutes from "./routes/brand.routes.js";
import processRoutes from "./routes/process.routes.js";
import brandProcessRoutes from "./routes/brandProcess.routes.js";
import allocationRoutes from "./routes/allocation.routes.js";
import holidayRoutes from "./routes/holiday.routes.js";
import weeklyOffRoutes from "./routes/weeklyOff.routes.js";
import leaveRoutes from "./routes/leave.routes.js";
import coverageRequirementRoutes from "./routes/coverageRequirement.routes.js";

dotenv.config();

const app = express();

// Global middleware

app.use(helmet());

app.use(cors({
    origin: process.env.FRONTEND_URL
        || "http://localhost:5173"
}));

app.use(express.json({ limit: "1mb" }));

app.use(morgan("dev"));

// Root endpoint

app.get("/", (req, res) => {

    res.json({
        success: true,
        message: "Welcome to RosterIQ API",
        version: "1.0.0"
    });

});

// Application health

app.get("/api/health", (req, res) => {

    res.json({
        status: "healthy",
        service: "RosterIQ API",
        timestamp: new Date().toISOString(),
        uptime: process.uptime()
    });

});

// Database health

app.get(
    "/api/health/database",
    asyncHandler(async (req, res) => {

        await query("SELECT 1");

        res.json({
            success: true,
            message: "Database connected successfully",
            timestamp: new Date().toISOString()
        });

    })
);

// Feature routes

app.use("/api/pods", podRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/brands", brandRoutes);
app.use("/api/processes", processRoutes);
app.use("/api/brand-processes", brandProcessRoutes);
app.use("/api/allocations", allocationRoutes);
app.use("/api/holidays", holidayRoutes);
app.use("/api/weekly-offs", weeklyOffRoutes);
app.use("/api/leaves", leaveRoutes);
app.use("/api/coverage-requirements", coverageRequirementRoutes);

// Error middleware must be registered last.

app.use(notFound);

app.use(errorHandler);

export default app;