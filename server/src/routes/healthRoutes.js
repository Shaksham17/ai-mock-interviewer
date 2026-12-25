import { Router } from "express";
import { getHealth, getReadiness } from "../controllers/healthController.js";

const healthRoutes = Router();

healthRoutes.get("/", getHealth);
healthRoutes.get("/ready", getReadiness);

export default healthRoutes;
