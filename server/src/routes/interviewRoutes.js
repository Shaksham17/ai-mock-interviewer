import { Router } from "express";
import * as interviewController from "../controllers/interviewController.js";
import requireDatabase from "../middleware/requireDatabase.js";
import asyncHandler from "../utils/asyncHandler.js";

const interviewRoutes = Router();

interviewRoutes.use(requireDatabase);

interviewRoutes.post("/", asyncHandler(interviewController.createInterview));
interviewRoutes.get("/", asyncHandler(interviewController.listInterviews));
interviewRoutes.get("/:id/questions", asyncHandler(interviewController.getInterviewQuestions));
interviewRoutes.post("/:id/answers", asyncHandler(interviewController.submitAnswer));
interviewRoutes.patch("/:id/progress", asyncHandler(interviewController.updateProgress));
interviewRoutes.post("/:id/complete", asyncHandler(interviewController.completeInterview));
interviewRoutes.post("/:id/evaluate", asyncHandler(interviewController.evaluateInterview));
interviewRoutes.get("/:id/report", asyncHandler(interviewController.getInterviewReport));
interviewRoutes.get("/:id", asyncHandler(interviewController.getInterview));

export default interviewRoutes;
