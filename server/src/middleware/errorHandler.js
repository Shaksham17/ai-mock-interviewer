import mongoose from "mongoose";
import HttpError from "../utils/HttpError.js";

export function notFoundHandler(request, _response, next) {
  next(
    new HttpError(
      404,
      "ROUTE_NOT_FOUND",
      `No route matches ${request.method} ${request.originalUrl}.`,
    ),
  );
}

export function errorHandler(error, _request, response, _next) {
  const isHttpError = error instanceof HttpError;
  let statusCode = isHttpError ? error.statusCode : 500;
  let code = isHttpError ? error.code : "INTERNAL_SERVER_ERROR";
  let message = isHttpError
    ? error.message
    : "An unexpected server error occurred.";
  let details = isHttpError ? error.details : undefined;

  if (error.type === "entity.parse.failed") {
    statusCode = 400;
    code = "INVALID_JSON";
    message = "The request body must contain valid JSON.";
    details = undefined;
  } else if (error.type === "entity.too.large") {
    statusCode = 413;
    code = "REQUEST_TOO_LARGE";
    message = "The request body exceeds the 64 KB limit.";
    details = undefined;
  } else if (error instanceof mongoose.Error.CastError) {
    statusCode = 400;
    code = "INVALID_VALUE";
    message = `Invalid value for ${error.path}.`;
    details = undefined;
  } else if (error instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    code = "VALIDATION_ERROR";
    message = "The request contains invalid data.";
    details = Object.values(error.errors).map((item) => ({
      field: item.path,
      message: item.message,
    }));
  } else if (error?.code === 11000) {
    statusCode = 409;
    code = "DUPLICATE_RESOURCE";
    message = "A resource with these values already exists.";
    details = undefined;
  } else if (
    [
      "MongooseServerSelectionError",
      "MongoServerSelectionError",
      "MongoNetworkError",
      "MongooseNetworkError",
    ].includes(error.name)
  ) {
    statusCode = 503;
    code = "DATABASE_UNAVAILABLE";
    message = "Database connectivity was lost while handling the request.";
    details = undefined;
  } else if (!isHttpError) {
    console.error("Unhandled API error.", {
      errorName: typeof error?.name === "string" ? error.name : "Error",
    });
    statusCode = 500;
    code = "INTERNAL_SERVER_ERROR";
    message = "An unexpected server error occurred.";
    details = undefined;
  }

  response.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      ...(details === undefined ? {} : { details }),
    },
  });
}
