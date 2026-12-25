import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluateWithGemini } from "../src/providers/geminiEvaluationProvider.js";
import { evaluateAnswer } from "../src/services/evaluationService.js";

const input = {
  targetRole: "Backend Engineer",
  questionText: "How would you protect a service from overload?",
  topic: "Node.js",
  difficulty: "Medium",
  expectedConcepts: ["back-pressure", "timeouts"],
  transcript: "I would add back-pressure and timeouts, then validate behavior under load.",
};

const modelEvaluation = {
  technicalAccuracy: 10,
  relevance: 8,
  depth: 6,
  clarity: 4,
  communication: 2,
  overallScore: 10,
  strengths: ["Identified back-pressure."],
  missingConcepts: ["circuit breakers"],
  technicalMistakes: [],
  improvements: ["Explain how the timeout budget is selected."],
  feedback: "The response covers a useful overload control but needs more detail.",
  improvedAnswer: "I would define a request budget, apply timeouts, and use back-pressure to bound queued work.",
};

function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function geminiResponse(value = modelEvaluation) {
  return jsonResponse({
    candidates: [{ content: { parts: [{ text: JSON.stringify(value) }] } }],
  });
}

test("Gemini request keeps credentials server-side and includes interview context", async () => {
  let requestUrl;
  let requestOptions;
  const result = await evaluateWithGemini(input, {
    apiKey: "test-only-key",
    model: "gemini-test-model",
    fetchImpl: async (url, options) => {
      requestUrl = url;
      requestOptions = options;
      return geminiResponse();
    },
  });

  assert.equal(
    requestUrl,
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-test-model:generateContent",
  );
  assert.equal(requestOptions.headers["x-goog-api-key"], "test-only-key");
  assert.equal(JSON.parse(requestOptions.body).generationConfig.responseMimeType, "application/json");
  const sentContext = JSON.parse(JSON.parse(requestOptions.body).contents[0].parts[0].text);
  assert.equal(sentContext.question, input.questionText);
  assert.equal(sentContext.candidateTranscript, input.transcript);
  assert.equal(sentContext.targetRole, input.targetRole);
  assert.equal(sentContext.topic, input.topic);
  assert.equal(sentContext.difficulty, input.difficulty);
  assert.deepEqual(sentContext.expectedConcepts, input.expectedConcepts);
  assert.deepEqual(result, modelEvaluation);
});

test("evaluation scores use the documented weighted rubric and cap uninformative transcripts", async () => {
  const options = {
    provider: "gemini",
    geminiOptions: {
      apiKey: "test-only-key",
      fetchImpl: async () => geminiResponse(),
    },
  };
  const evaluation = await evaluateAnswer(input, options);
  assert.equal(evaluation.overallScore, 7);
  assert.equal(evaluation.scoreScale, 10);
  assert.equal(evaluation.evaluationMethod, "gemini");

  const briefAnswer = await evaluateAnswer({ ...input, transcript: "No idea" }, options);
  assert.equal(briefAnswer.technicalAccuracy, 2);
  assert.equal(briefAnswer.overallScore, 2);
  assert.match(briefAnswer.feedback, /too brief to assess reliably/i);
});

test("empty transcripts and malformed provider output never produce saved-score data", async () => {
  await assert.rejects(
    evaluateAnswer({ ...input, transcript: "  " }, {
      provider: "gemini",
      geminiOptions: { apiKey: "test-only-key", fetchImpl: async () => geminiResponse() },
    }),
    (error) => error.code === "EMPTY_TRANSCRIPT",
  );

  await assert.rejects(
    evaluateAnswer(input, {
      provider: "gemini",
      geminiOptions: {
        apiKey: "test-only-key",
        fetchImpl: async () => geminiResponse({ ...modelEvaluation, technicalAccuracy: 11 }),
      },
    }),
    (error) => error.code === "EVALUATION_INVALID_RESPONSE" && error.statusCode === 502,
  );
});

test("Gemini request failures and timeouts are explicit and retryable", async () => {
  await assert.rejects(
    evaluateWithGemini(input, {
      apiKey: "",
      fetchImpl: async () => {
        throw new Error("This fetch must not run without a server API key.");
      },
    }),
    (error) => error.code === "EVALUATION_NOT_CONFIGURED" && error.statusCode === 503,
  );

  await assert.rejects(
    evaluateWithGemini(input, {
      apiKey: "test-only-key",
      timeoutMs: 5,
      fetchImpl: (_url, { signal }) => new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => {
          reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
        }, { once: true });
      }),
    }),
    (error) => error.code === "EVALUATION_TIMEOUT" && error.statusCode === 504,
  );
});
