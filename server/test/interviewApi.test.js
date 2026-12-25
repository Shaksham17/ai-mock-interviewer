import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import mongoose from "mongoose";
import { errorHandler } from "../src/middleware/errorHandler.js";
import { generateQuestions, supportedTopics } from "../src/providers/questionProvider.js";
import HttpError from "../src/utils/HttpError.js";

const testDatabaseUri = process.env.TEST_MONGODB_URI;
let app;
let server;
let baseUrl;
let models;
let nativeFetch;
let failNextGeminiRequest = false;
const geminiInputs = [];

test("mock provider creates 15 distinct questions per topic and difficulty", async () => {
  assert.equal(supportedTopics.length, 8);
  for (const difficulty of ["Easy", "Medium", "Hard"]) {
    const questions = await generateQuestions({
      topics: ["React"],
      difficulty,
      count: 15,
      targetRole: "Frontend Engineer",
    });
    assert.equal(questions.length, 15);
    assert.equal(new Set(questions.map((question) => question.questionText)).size, 15);
    assert.ok(questions.every((question) => question.topic === "React"));
    assert.ok(questions.every((question) => question.difficulty === difficulty));
  }
});

test("central error handler preserves service-unavailable response codes", () => {
  let statusCode;
  let payload;
  const response = {
    status(value) {
      statusCode = value;
      return this;
    },
    json(value) {
      payload = value;
      return this;
    },
  };

  errorHandler(
    new HttpError(503, "DATABASE_UNAVAILABLE", "MongoDB is not connected."),
    {},
    response,
    () => {},
  );

  assert.equal(statusCode, 503);
  assert.equal(payload.error.code, "DATABASE_UNAVAILABLE");
});

if (!testDatabaseUri) {
  test("interview API integration", { skip: "Set TEST_MONGODB_URI to an isolated MongoDB test database." }, () => {});
} else {
  const testDatabaseName = new URL(testDatabaseUri).pathname.replace(/^\//, "").split("/")[0];
  if (!/test/i.test(testDatabaseName)) {
    throw new Error("TEST_MONGODB_URI must point to a database whose name contains 'test'.");
  }
  process.env.MONGODB_URI = testDatabaseUri;

  before(async () => {
    process.env.EVALUATION_PROVIDER = "gemini";
    process.env.GEMINI_API_KEY = "integration-test-key";
    process.env.CLIENT_ORIGINS = "http://localhost:5173";
    nativeFetch = globalThis.fetch;
    globalThis.fetch = async (resource, options) => {
      const url = typeof resource === "string" ? resource : resource.url;
      if (!url.startsWith("https://generativelanguage.googleapis.com/")) {
        return nativeFetch(resource, options);
      }

      const body = JSON.parse(options.body);
      geminiInputs.push(JSON.parse(body.contents[0].parts[0].text));
      if (failNextGeminiRequest) {
        failNextGeminiRequest = false;
        return new Response("provider unavailable", { status: 500 });
      }

      return new Response(JSON.stringify({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                technicalAccuracy: 7,
                relevance: 8,
                depth: 6,
                clarity: 8,
                communication: 7,
                overallScore: 7,
                strengths: ["The answer gave a concrete reliability control."],
                missingConcepts: ["circuit breakers"],
                technicalMistakes: [],
                improvements: ["Explain when to use back-pressure."],
                feedback: "The response is relevant but could compare more failure controls.",
                improvedAnswer: "I would use timeouts to bound latency and back-pressure to protect downstream services.",
              }),
            }],
          },
        }],
      }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    app = (await import("../src/app.js")).default;
    models = await Promise.all([
      import("../src/models/Answer.js"),
      import("../src/models/Evaluation.js"),
      import("../src/models/InterviewSession.js"),
      import("../src/models/Question.js"),
    ]);
    await mongoose.connect(testDatabaseUri);
    await Promise.all(models.map(({ default: Model }) => Model.init()));
    await Promise.all(models.map(({ default: Model }) => Model.deleteMany({})));

    server = app.listen(0, "127.0.0.1");
    await new Promise((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (nativeFetch) globalThis.fetch = nativeFetch;
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
    if (mongoose.connection.readyState === 1) {
      await Promise.all(models.map(({ default: Model }) => Model.deleteMany({})));
      await mongoose.disconnect();
    }
  });

  async function request(path, { method = "GET", body, headers = {} } = {}) {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return {
      status: response.status,
      json: await response.json(),
      headers: response.headers,
    };
  }

  test("creates sessions, preserves progress, prevents duplicate answers, and returns reports", async () => {
    const allowedOrigin = await request("/api/health", {
      headers: { origin: "http://localhost:5173" },
    });
    assert.equal(allowedOrigin.status, 200);
    assert.equal(allowedOrigin.headers.get("access-control-allow-origin"), "http://localhost:5173");

    const blockedOrigin = await request("/api/health", {
      headers: { origin: "https://unexpected.example" },
    });
    assert.equal(blockedOrigin.status, 403);
    assert.equal(blockedOrigin.json.error.code, "CORS_ORIGIN_DENIED");

    const preflight = await fetch(`${baseUrl}/api/interviews`, {
      method: "OPTIONS",
      headers: {
        origin: "http://localhost:5173",
        "access-control-request-method": "POST",
        "access-control-request-headers": "content-type",
      },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("access-control-allow-methods"), "GET, POST, PATCH, OPTIONS");

    const readiness = await request("/api/health/ready");
    assert.equal(readiness.status, 200);
    assert.equal(readiness.json.status, "ready");

    const invalidCreate = await request("/api/interviews", {
      method: "POST",
      body: { targetRole: "Engineer" },
    });
    assert.equal(invalidCreate.status, 400);
    assert.equal(invalidCreate.json.error.code, "VALIDATION_ERROR");

    const created = await request("/api/interviews", {
      method: "POST",
      body: {
        candidateName: "Demo Candidate",
        targetRole: "Backend Engineer",
        selectedTopics: ["Node.js", "SQL"],
        difficulty: "Medium",
        totalQuestions: 5,
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.json.success, true);
    assert.equal(created.json.data.interview.status, "created");
    assert.equal(created.json.data.interview.questions.length, 5);
    const interviewId = created.json.data.interview.id;
    const questionIds = created.json.data.interview.questions.map((question) => question.id);

    const questions = await request(`/api/interviews/${interviewId}/questions`);
    assert.equal(questions.status, 200);
    assert.equal(questions.json.data.questions.length, 5);
    assert.equal(questions.json.data.questions[0].isAnswered, false);
    assert.equal(
      new Set(questions.json.data.questions.map((question) => question.questionText)).size,
      5,
      "the provider should create distinct questions within the session",
    );

    const invalidId = await request("/api/interviews/not-an-object-id");
    assert.equal(invalidId.status, 400);
    assert.equal(invalidId.json.error.code, "VALIDATION_ERROR");

    const firstAnswerInput = {
      questionId: questionIds[0],
      transcript: "First, I would inspect the event loop and asynchronous I/O because that explains the delays. For example, I would compare queue time with response time.",
      duration: 42,
    };
    const emptyAnswer = await request(`/api/interviews/${interviewId}/answers`, {
      method: "POST",
      body: { ...firstAnswerInput, transcript: " " },
    });
    assert.equal(emptyAnswer.status, 400);
    assert.equal(emptyAnswer.json.error.code, "VALIDATION_ERROR");

    const firstAnswer = await request(`/api/interviews/${interviewId}/answers`, {
      method: "POST",
      body: firstAnswerInput,
    });
    assert.equal(firstAnswer.status, 201);
    assert.equal(firstAnswer.json.data.interview.currentQuestionIndex, 1);
    assert.equal(firstAnswer.json.data.interview.status, "in_progress");

    const duplicateAnswer = await request(`/api/interviews/${interviewId}/answers`, {
      method: "POST",
      body: firstAnswerInput,
    });
    assert.equal(duplicateAnswer.status, 409);
    assert.equal(duplicateAnswer.json.error.code, "ANSWER_ALREADY_SUBMITTED");

    const incompleteCompletion = await request(`/api/interviews/${interviewId}/complete`, { method: "POST" });
    assert.equal(incompleteCompletion.status, 409);
    assert.equal(incompleteCompletion.json.error.code, "INTERVIEW_INCOMPLETE");

    const reportBeforeComplete = await request(`/api/interviews/${interviewId}/report`);
    assert.equal(reportBeforeComplete.status, 409);

    const progress = await request(`/api/interviews/${interviewId}/progress`, {
      method: "PATCH",
      body: { currentQuestionIndex: 2 },
    });
    assert.equal(progress.status, 200);
    assert.equal(progress.json.data.interview.currentQuestionIndex, 2);
    assert.ok(progress.json.data.interview.skippedQuestionIds.includes(questionIds[1]));

    const secondAnswer = await request(`/api/interviews/${interviewId}/answers`, {
      method: "POST",
      body: {
        questionId: questionIds[2],
        transcript: "First, I would measure stream back-pressure and buffer size because an unbounded queue can increase memory use. Then I would add limits and test under realistic load.",
        duration: 55,
      },
    });
    assert.equal(secondAnswer.status, 201);
    assert.equal(secondAnswer.json.data.interview.currentQuestionIndex, 3);

    const skippedFourth = await request(`/api/interviews/${interviewId}/progress`, {
      method: "PATCH",
      body: { currentQuestionIndex: 4 },
    });
    assert.equal(skippedFourth.status, 200);
    const skippedFifth = await request(`/api/interviews/${interviewId}/progress`, {
      method: "PATCH",
      body: { currentQuestionIndex: 5 },
    });
    assert.equal(skippedFifth.status, 200);

    const completed = await request(`/api/interviews/${interviewId}/complete`, { method: "POST" });
    assert.equal(completed.status, 200);
    assert.equal(completed.json.data.interview.status, "completed");
    assert.ok(completed.json.data.interview.completedAt);

    failNextGeminiRequest = true;
    const failedEvaluation = await request(`/api/interviews/${interviewId}/evaluate`, { method: "POST" });
    assert.equal(failedEvaluation.status, 502);
    assert.equal(failedEvaluation.json.error.code, "EVALUATION_PROVIDER_REJECTED");
    const partiallyEvaluated = await request(`/api/interviews/${interviewId}`);
    const savedEvaluationCount = partiallyEvaluated.json.data.interview.answers
      .filter((answer) => answer.evaluation && typeof answer.evaluation === "object")
      .length;
    assert.ok(savedEvaluationCount > 0);
    assert.ok(savedEvaluationCount < 2);

    const incompleteReport = await request(`/api/interviews/${interviewId}/report`);
    assert.equal(incompleteReport.status, 409);
    assert.equal(incompleteReport.json.error.code, "REPORT_NOT_READY");

    const evaluated = await request(`/api/interviews/${interviewId}/evaluate`, { method: "POST" });
    assert.equal(evaluated.status, 200);
    assert.equal(evaluated.json.data.report.evaluationMethod, "gemini");
    assert.equal(evaluated.json.data.report.evaluatedAnswerCount, 2);
    assert.equal(evaluated.json.data.report.overallScore, 7);
    assert.equal(evaluated.json.data.report.interview.answeredQuestionCount, 2);
    assert.equal(evaluated.json.data.report.interview.skippedQuestionCount, 3);
    assert.ok(evaluated.json.data.report.interview.durationSeconds >= 0);
    assert.ok(evaluated.json.data.report.interview.startedAt);
    assert.ok(evaluated.json.data.report.recommendedTopics.length > 0);
    assert.ok(evaluated.json.data.report.recommendedTopics[0].topic);
    assert.ok(evaluated.json.data.report.overallScore >= 0);
    assert.ok(evaluated.json.data.report.overallScore <= 10);
    assert.equal(evaluated.json.data.report.questionFeedback[0].evaluation.improvedAnswer.length > 0, true);
    assert.ok(geminiInputs.every((context) =>
      context.targetRole === "Backend Engineer"
      && typeof context.question === "string"
      && typeof context.candidateTranscript === "string"
      && ["Node.js", "SQL"].includes(context.topic)
      && context.difficulty === "Medium"
      && Array.isArray(context.expectedConcepts),
    ));

    const report = await request(`/api/interviews/${interviewId}/report`);
    assert.equal(report.status, 200);
    assert.equal(report.json.data.report.questionFeedback.length, 2);
    assert.equal(report.json.data.report.metrics.technicalAccuracy >= 0, true);
    assert.equal(report.json.data.report.interview.status, "completed");
    assert.equal(report.json.data.report.interview.answeredQuestionCount, 2);
    assert.ok(report.json.data.report.interview.durationSeconds >= 0);
    assert.ok(report.json.data.report.recommendedTopics.length > 0);

    const interview = await request(`/api/interviews/${interviewId}`);
    assert.equal(interview.status, 200);
    assert.equal(interview.json.data.interview.answers.length, 2);
    assert.equal(interview.json.data.interview.answers[0].evaluation.overallScore, 7);
    assert.ok(interview.json.data.interview.answers[0].evaluation.missingConcepts.length > 0);

    const history = await request("/api/interviews?status=completed&page=1&limit=10");
    assert.equal(history.status, 200);
    assert.equal(history.json.data.pagination.total, 1);
    assert.equal(history.json.data.interviews[0].id, interviewId);

    const missingInterview = await request(`/api/interviews/${new mongoose.Types.ObjectId()}`);
    assert.equal(missingInterview.status, 404);
    assert.equal(missingInterview.json.error.code, "INTERVIEW_NOT_FOUND");
  });
}
