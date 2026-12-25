import assert from "node:assert/strict";
import { test } from "node:test";

process.env.MONGODB_URI = "";
const [{ default: requireDatabase }, { getReadiness }] = await Promise.all([
  import("../src/middleware/requireDatabase.js"),
  import("../src/controllers/healthController.js"),
]);

test("interview APIs fail explicitly when MongoDB is disconnected", async () => {
  let databaseError;
  await requireDatabase({}, {}, (error) => { databaseError = error; });
  assert.equal(databaseError?.statusCode, 503);
  assert.equal(databaseError?.code, "DATABASE_UNAVAILABLE");
});

test("readiness reports 503 when the database is disconnected", async () => {
  let statusCode;
  let body;
  const response = {
    status(value) {
      statusCode = value;
      return this;
    },
    json(value) {
      body = value;
      return this;
    },
  };

  await getReadiness({}, response);

  assert.equal(statusCode, 503);
  assert.equal(body.status, "not_ready");
  assert.equal(body.database.connected, false);
});
