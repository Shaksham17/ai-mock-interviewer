import { connectDatabase, getDatabaseStatus } from "../database/connect.js";

export function getHealth(_request, response) {
  response.json({
    status: "ok",
    service: "ai-mock-interviewer-api",
    database: getDatabaseStatus(),
  });
}

export async function getReadiness(_request, response) {
  let database = getDatabaseStatus();
  if (database.configured && !database.connected) {
    try {
      await connectDatabase();
    } catch (error) {
      console.error("MongoDB readiness check failed.", {
        errorName: typeof error?.name === "string" ? error.name : "Error",
      });
    }
    database = getDatabaseStatus();
  }
  const ready = database.connected;
  response.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "not_ready",
    service: "ai-mock-interviewer-api",
    database,
  });
}
