import { clientOrigins } from "../config/env.js";
import HttpError from "../utils/HttpError.js";

export function createCorsMiddleware(allowedOrigins) {
  return (request, response, next) => {
    const origin = request.get("Origin");
    if (!origin) {
      return request.method === "OPTIONS" ? response.sendStatus(204) : next();
    }
    if (!allowedOrigins.includes(origin)) {
      return next(new HttpError(403, "CORS_ORIGIN_DENIED", "This client origin is not allowed."));
    }

    response.setHeader("Access-Control-Allow-Origin", origin);
    response.vary("Origin");
    if (request.method === "OPTIONS") {
      response.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS");
      response.setHeader("Access-Control-Allow-Headers", "Accept, Content-Type");
      response.setHeader("Access-Control-Max-Age", "600");
      return response.sendStatus(204);
    }
    return next();
  };
}

export default createCorsMiddleware(clientOrigins);
