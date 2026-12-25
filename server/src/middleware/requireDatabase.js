import mongoose from "mongoose";
import { connectDatabase } from "../database/connect.js";
import HttpError from "../utils/HttpError.js";

export default async function requireDatabase(_request, _response, next) {
  if (mongoose.connection.readyState !== 1) {
    try {
      const connected = await connectDatabase();
      if (connected) return next();
    } catch (error) {
      console.error("MongoDB connection failed while handling an API request.", {
        errorName: typeof error?.name === "string" ? error.name : "Error",
      });
    }
    return next(new HttpError(
      503,
      "DATABASE_UNAVAILABLE",
      "Interview storage is unavailable. Configure and connect MongoDB before using interview APIs.",
    ));
  }
  return next();
}
