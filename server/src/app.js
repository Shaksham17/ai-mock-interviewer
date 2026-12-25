import express from "express";
import cors from "./middleware/cors.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import interviewRoutes from "./routes/interviewRoutes.js";
import healthRoutes from "./routes/healthRoutes.js";

const app = express();

app.use(cors);
app.use(express.json({ limit: "64kb" }));
app.use("/api/health", healthRoutes);
app.use("/api/interviews", interviewRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
