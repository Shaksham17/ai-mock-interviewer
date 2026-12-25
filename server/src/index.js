import { fileURLToPath } from "node:url";
import path from "node:path";
import app from "./app.js";
import { port, requestTimeoutMs } from "./config/env.js";
import { connectDatabase } from "./database/connect.js";

export async function startServer() {
  await connectDatabase();

  const server = app.listen(port, "0.0.0.0", () => {
    console.info(`API server listening on port ${port}.`);
  });
  server.requestTimeout = requestTimeoutMs;
  server.timeout = requestTimeoutMs;
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer().catch((error) => {
    console.error("Failed to start the API server.", {
      errorName: typeof error?.name === "string" ? error.name : "Error",
    });
    process.exitCode = 1;
  });
}
