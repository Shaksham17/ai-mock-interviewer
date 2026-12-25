import { evaluationProvider } from "../config/env.js";
import { evaluateWithGemini, GeminiEvaluationError } from "../providers/geminiEvaluationProvider.js";
import { evaluateWithHeuristicDemo } from "../providers/heuristicDemoEvaluationProvider.js";
import HttpError from "../utils/HttpError.js";

const scoreFields = [
  "technicalAccuracy",
  "relevance",
  "depth",
  "clarity",
  "communication",
];

const scoringWeights = {
  technicalAccuracy: 0.3,
  relevance: 0.25,
  depth: 0.2,
  clarity: 0.15,
  communication: 0.1,
};

function invalidEvaluation() {
  return new HttpError(
    502,
    "EVALUATION_INVALID_RESPONSE",
    "The evaluation provider returned data that did not match the required format. Retry the evaluation.",
  );
}

function validateStringList(value) {
  return Array.isArray(value)
    && value.length <= 8
    && value.every((item) => typeof item === "string" && item.trim().length > 0 && item.trim().length <= 500);
}

function validateProviderResult(result) {
  if (!result || typeof result !== "object" || Array.isArray(result)) throw invalidEvaluation();
  for (const field of [...scoreFields, "overallScore"]) {
    if (!Number.isInteger(result[field]) || result[field] < 0 || result[field] > 10) {
      throw invalidEvaluation();
    }
  }
  for (const field of ["strengths", "missingConcepts", "technicalMistakes", "improvements"]) {
    if (!validateStringList(result[field])) throw invalidEvaluation();
  }
  for (const [field, maximumLength] of [["feedback", 1800], ["improvedAnswer", 4000]]) {
    if (
      typeof result[field] !== "string"
      || result[field].trim().length === 0
      || result[field].trim().length > maximumLength
    ) {
      throw invalidEvaluation();
    }
  }
}

export function calculateOverallScore(evaluation) {
  const weightedScore = scoreFields.reduce(
    (score, field) => score + evaluation[field] * scoringWeights[field],
    0,
  );
  return Math.round(weightedScore);
}

function formatProviderError(error) {
  if (error instanceof GeminiEvaluationError) {
    return new HttpError(error.statusCode, error.code, error.message);
  }
  return error;
}

export async function evaluateAnswer(
  input,
  { provider = evaluationProvider, geminiOptions } = {},
) {
  const transcript = typeof input.transcript === "string" ? input.transcript.trim() : "";
  if (!transcript) {
    throw new HttpError(
      422,
      "EMPTY_TRANSCRIPT",
      "There is no answer text to evaluate. Submit a transcript before generating feedback.",
    );
  }

  let providerResult;
  try {
    if (provider === "gemini") {
      providerResult = await evaluateWithGemini({ ...input, transcript }, geminiOptions);
    } else if (provider === "heuristic_demo") {
      providerResult = evaluateWithHeuristicDemo({ ...input, transcript });
    } else {
      throw new HttpError(
        500,
        "INVALID_EVALUATION_PROVIDER",
        "The configured evaluation provider is not supported.",
      );
    }
  } catch (error) {
    throw formatProviderError(error);
  }

  validateProviderResult(providerResult);
  const insufficientTranscript = transcript.split(/\s+/).length < 3;
  const evaluation = Object.fromEntries(
    [...scoreFields, "strengths", "missingConcepts", "technicalMistakes", "improvements", "feedback", "improvedAnswer"]
      .map((field) => [field, providerResult[field]]),
  );

  if (insufficientTranscript) {
    for (const field of scoreFields) evaluation[field] = Math.min(evaluation[field], 2);
    evaluation.feedback = `The transcript is too brief to assess reliably. ${evaluation.feedback}`;
  }

  return {
    ...evaluation,
    overallScore: calculateOverallScore(evaluation),
    evaluationMethod: provider,
    scoreScale: 10,
  };
}
