import { supportedTopics } from "../providers/questionProvider.js";
import HttpError from "../utils/HttpError.js";

const difficultyValues = new Map([
  ["easy", "Easy"],
  ["medium", "Medium"],
  ["hard", "Hard"],
]);

function invalid(details) {
  throw new HttpError(
    400,
    "VALIDATION_ERROR",
    "The request contains invalid data.",
    details,
  );
}

function readBody(body) {
  if (body === null || typeof body !== "object" || Array.isArray(body)) {
    invalid([{ field: "body", message: "A JSON object is required." }]);
  }
  return body;
}

export function validateObjectId(value, field = "id") {
  if (typeof value !== "string" || !/^[a-f\d]{24}$/i.test(value)) {
    invalid([{ field, message: "A valid 24-character MongoDB id is required." }]);
  }
  return value;
}

export function validateCreateInterview(body) {
  const input = readBody(body);
  const details = [];

  const targetRole =
    typeof input.targetRole === "string" ? input.targetRole.trim() : "";
  if (targetRole.length < 2 || targetRole.length > 100) {
    details.push({ field: "targetRole", message: "Target role must be 2–100 characters." });
  }

  let selectedTopics = [];
  if (!Array.isArray(input.selectedTopics) || input.selectedTopics.length < 1 || input.selectedTopics.length > supportedTopics.length) {
    details.push({
      field: "selectedTopics",
      message: `Choose between 1 and ${supportedTopics.length} supported topics.`,
    });
  } else {
    const topicByNormalizedName = new Map(
      supportedTopics.map((topic) => [topic.toLowerCase(), topic]),
    );
    selectedTopics = input.selectedTopics.map((topic) =>
      typeof topic === "string" ? topic.trim() : "",
    );
    const canonicalTopics = selectedTopics.map((topic) =>
      topicByNormalizedName.get(topic.toLowerCase()),
    );

    if (canonicalTopics.some((topic) => !topic)) {
      details.push({
        field: "selectedTopics",
        message: "One or more topics are not supported.",
        supportedTopics,
      });
    } else if (new Set(canonicalTopics).size !== canonicalTopics.length) {
      details.push({ field: "selectedTopics", message: "Topics must be unique." });
    } else {
      selectedTopics = canonicalTopics;
    }
  }

  const difficulty =
    typeof input.difficulty === "string"
      ? difficultyValues.get(input.difficulty.trim().toLowerCase())
      : undefined;
  if (!difficulty) {
    details.push({ field: "difficulty", message: "Difficulty must be Easy, Medium, or Hard." });
  }

  if (![5, 10, 15].includes(input.totalQuestions)) {
    details.push({ field: "totalQuestions", message: "Question count must be 5, 10, or 15." });
  }

  let candidateName = null;
  if (input.candidateName !== undefined && input.candidateName !== null) {
    if (typeof input.candidateName !== "string" || input.candidateName.trim().length > 100) {
      details.push({ field: "candidateName", message: "Candidate name must be at most 100 characters." });
    } else {
      candidateName = input.candidateName.trim() || null;
    }
  }

  if (details.length > 0) invalid(details);
  return {
    candidateName,
    targetRole,
    selectedTopics,
    difficulty,
    totalQuestions: input.totalQuestions,
  };
}

export function validateAnswerBody(body) {
  const input = readBody(body);
  const details = [];
  const questionId =
    typeof input.questionId === "string" ? input.questionId.trim() : "";
  const transcript =
    typeof input.transcript === "string" ? input.transcript.trim() : "";
  const duration = input.duration === undefined ? 0 : input.duration;

  if (!/^[a-f\d]{24}$/i.test(questionId)) {
    details.push({ field: "questionId", message: "A valid questionId is required." });
  }
  if (transcript.length < 1 || transcript.length > 20_000) {
    details.push({ field: "transcript", message: "Transcript must be 1–20,000 characters." });
  }
  if (typeof duration !== "number" || !Number.isFinite(duration) || duration < 0 || duration > 7_200) {
    details.push({ field: "duration", message: "Duration must be a number between 0 and 7,200 seconds." });
  }

  if (details.length > 0) invalid(details);
  return { questionId, transcript, duration };
}

export function validateProgressBody(body) {
  const input = readBody(body);
  if (!Number.isSafeInteger(input.currentQuestionIndex) || input.currentQuestionIndex < 0) {
    invalid([{
      field: "currentQuestionIndex",
      message: "currentQuestionIndex must be a non-negative integer.",
    }]);
  }
  return { currentQuestionIndex: input.currentQuestionIndex };
}

export function validatePagination(query) {
  const details = [];
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 20 : Number(query.limit);

  if (!Number.isSafeInteger(page) || page < 1) {
    details.push({ field: "page", message: "Page must be a positive integer." });
  }
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    details.push({ field: "limit", message: "Limit must be an integer from 1 to 100." });
  }
  if (query.status !== undefined && !["created", "in_progress", "completed"].includes(query.status)) {
    details.push({ field: "status", message: "Status must be created, in_progress, or completed." });
  }
  if (details.length > 0) invalid(details);

  return { page, limit, status: query.status };
}
