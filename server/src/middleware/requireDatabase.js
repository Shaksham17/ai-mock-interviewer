import mongoose from "mongoose";
import HttpError from "../utils/HttpError.js";

export default function requireDatabase(_request, _response, next) {
  if (mongoose.connection.readyState !== 1) {
    return next(
      new HttpError(
        503,
        "DATABASE_UNAVAILABLE",
        "Interview storage is unavailable. Configure and connect MongoDB before using interview APIs.",
      ),
    );
  }
  return next();
}
