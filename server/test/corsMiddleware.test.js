import assert from "node:assert/strict";
import { test } from "node:test";
import { createCorsMiddleware } from "../src/middleware/cors.js";

function createResponse() {
  return {
    headers: {},
    statusCode: null,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    vary(value) {
      this.headers.Vary = value;
    },
    sendStatus(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
  };
}

test("CORS allows configured origins and handles preflight without credentials", () => {
  const middleware = createCorsMiddleware(["https://client.example"]);
  const response = createResponse();
  let nextCalled = false;

  middleware(
    {
      method: "OPTIONS",
      get: (name) => name === "Origin" ? "https://client.example" : undefined,
    },
    response,
    () => { nextCalled = true; },
  );

  assert.equal(response.statusCode, 204);
  assert.equal(response.headers["Access-Control-Allow-Origin"], "https://client.example");
  assert.equal(response.headers["Access-Control-Allow-Methods"], "GET, POST, PATCH, OPTIONS");
  assert.equal(response.headers["Access-Control-Allow-Headers"], "Accept, Content-Type");
  assert.equal(response.headers["Access-Control-Allow-Credentials"], undefined);
  assert.equal(nextCalled, false);
});

test("CORS rejects unlisted browser origins and leaves originless requests alone", () => {
  const middleware = createCorsMiddleware(["https://client.example"]);
  let rejectedError;
  middleware(
    { method: "GET", get: () => "https://unexpected.example" },
    createResponse(),
    (error) => { rejectedError = error; },
  );
  assert.equal(rejectedError?.statusCode, 403);
  assert.equal(rejectedError?.code, "CORS_ORIGIN_DENIED");

  const response = createResponse();
  let nextCalled = false;
  middleware(
    { method: "GET", get: () => undefined },
    response,
    () => { nextCalled = true; },
  );
  assert.equal(nextCalled, true);
  assert.deepEqual(response.headers, {});
});
