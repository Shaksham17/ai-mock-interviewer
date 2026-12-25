import { getDatabaseStatus } from "../database/connect.js";

export function getHealth(_request, response) {
  response.json({
    status: "ok",
    service: "ai-mock-interviewer-api",
    database: getDatabaseStatus(),
  });
}

export function getReadiness(_request, response) {
  const database = getDatabaseStatus();
  const ready = database.connected;
  response.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "not_ready",
    service: "ai-mock-interviewer-api",
    database,
  });
}
