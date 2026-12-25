import mongoose from "mongoose";
import Answer from "../models/Answer.js";
import Evaluation from "../models/Evaluation.js";
import InterviewSession from "../models/InterviewSession.js";
import Question from "../models/Question.js";
import { generateQuestions } from "../providers/questionProvider.js";
import HttpError from "../utils/HttpError.js";
import { evaluateAnswer } from "./evaluationService.js";

const MAX_CONCURRENT_EVALUATIONS = 3;

function objectId(value) {
  return new mongoose.Types.ObjectId(value);
}

function serializeQuestion(question, index) {
  return {
    id: question._id.toString(),
    order: index + 1,
    questionText: question.questionText,
    category: question.category,
    topic: question.topic,
    difficulty: question.difficulty,
    expectedConcepts: question.expectedConcepts,
  };
}

function serializeEvaluation(evaluation) {
  const scoreScale = evaluation.scoreScale
    ?? (evaluation.evaluationMethod === "heuristic_demo" ? 100 : 10);
  const normalizeScore = (score) => Math.round((score * 10 / scoreScale) * 10) / 10;

  return {
    id: evaluation._id.toString(),
    answerId: evaluation.answerId.toString(),
    interviewId: evaluation.interviewId.toString(),
    technicalAccuracy: normalizeScore(evaluation.technicalAccuracy),
    relevance: normalizeScore(evaluation.relevance),
    depth: normalizeScore(evaluation.depth),
    clarity: normalizeScore(evaluation.clarity),
    communication: normalizeScore(evaluation.communication),
    overallScore: normalizeScore(evaluation.overallScore),
    strengths: evaluation.strengths,
    missingConcepts: evaluation.missingConcepts ?? [],
    technicalMistakes: evaluation.technicalMistakes ?? [],
    improvements: evaluation.improvements,
    feedback: evaluation.feedback,
    improvedAnswer: evaluation.improvedAnswer ?? "",
    evaluationMethod: evaluation.evaluationMethod,
    scoreScale: 10,
    createdAt: evaluation.createdAt,
  };
}

function serializeInterview(interview, answers = null) {
  const populatedQuestions = interview.questions.every(
    (question) => question && typeof question === "object" && question.questionText,
  );

  return {
    id: interview._id.toString(),
    candidateName: interview.candidateName,
    targetRole: interview.targetRole,
    selectedTopics: interview.selectedTopics,
    difficulty: interview.difficulty,
    totalQuestions: interview.totalQuestions,
    questions: populatedQuestions
      ? interview.questions.map(serializeQuestion)
      : interview.questions.map((question) => question.toString()),
    currentQuestionIndex: interview.currentQuestionIndex,
    skippedQuestionIds: interview.skippedQuestionIds.map((id) => id.toString()),
    status: interview.status,
    startedAt: interview.startedAt,
    completedAt: interview.completedAt,
    overallScore: interview.overallScore == null
      ? null
      : interview.overallScore > 10
        ? Math.round(interview.overallScore) / 10
        : interview.overallScore,
    createdAt: interview.createdAt,
    ...(answers !== null
      ? {
          answers: answers.map((answer) => ({
            id: answer._id.toString(),
            questionId: answer.questionId.toString(),
            transcript: answer.transcript,
            duration: answer.duration,
            submittedAt: answer.submittedAt,
            evaluation:
              answer.evaluation && typeof answer.evaluation.overallScore === "number"
                ? serializeEvaluation(answer.evaluation)
                : answer.evaluation?.toString() ?? null,
          })),
        }
      : {}),
  };
}

function findInterviewOrThrow(id) {
  return InterviewSession.findById(id);
}

async function getInterviewOrThrow(id, { populateQuestions = false } = {}) {
  const query = findInterviewOrThrow(id);
  if (populateQuestions) query.populate("questions");
  const interview = await query;
  if (!interview) {
    throw new HttpError(404, "INTERVIEW_NOT_FOUND", "Interview session was not found.");
  }
  return interview;
}

function throwDuplicateAnswer() {
  throw new HttpError(
    409,
    "ANSWER_ALREADY_SUBMITTED",
    "An answer has already been submitted for this question.",
  );
}

export async function createInterview(input) {
  const questionData = await generateQuestions({
    topics: input.selectedTopics,
    difficulty: input.difficulty,
    count: input.totalQuestions,
    targetRole: input.targetRole,
  });
  const questions = await Question.insertMany(questionData);

  try {
    const interview = await InterviewSession.create({
      ...input,
      questions: questions.map((question) => question._id),
    });
    interview.questions = questions;
    return serializeInterview(interview);
  } catch (error) {
    try {
      await Question.deleteMany({ _id: { $in: questions.map((question) => question._id) } });
    } catch (cleanupError) {
      console.error("Failed to remove orphaned questions after session creation failed:", cleanupError);
    }
    throw error;
  }
}

export async function listInterviews({ page, limit, status }) {
  const filter = status ? { status } : {};
  const [interviews, total] = await Promise.all([
    InterviewSession.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    InterviewSession.countDocuments(filter),
  ]);

  return {
    interviews: interviews.map((interview) => serializeInterview(interview)),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
}

export async function getInterview(id) {
  const interview = await getInterviewOrThrow(id, { populateQuestions: true });
  const answers = await Answer.find({ interviewId: interview._id })
    .sort({ submittedAt: 1 })
    .populate("evaluation");
  return serializeInterview(interview, answers);
}

export async function getInterviewQuestions(id) {
  const interview = await getInterviewOrThrow(id, { populateQuestions: true });
  const answers = await Answer.find({ interviewId: interview._id }).select("questionId");
  const answeredIds = new Set(answers.map((answer) => answer.questionId.toString()));
  const skippedIds = new Set(interview.skippedQuestionIds.map((questionId) => questionId.toString()));

  return {
    interviewId: interview._id.toString(),
    currentQuestionIndex: interview.currentQuestionIndex,
    questions: interview.questions.map((question, index) => ({
      ...serializeQuestion(question, index),
      isAnswered: answeredIds.has(question._id.toString()),
      isSkipped: skippedIds.has(question._id.toString()),
    })),
  };
}

export async function submitAnswer(interviewId, input) {
  const interview = await getInterviewOrThrow(interviewId);
  if (interview.status === "completed") {
    throw new HttpError(409, "INTERVIEW_COMPLETED", "Answers cannot be submitted after an interview is completed.");
  }

  const questionIndex = interview.questions.findIndex(
    (questionId) => questionId.toString() === input.questionId,
  );
  if (questionIndex < 0) {
    throw new HttpError(404, "QUESTION_NOT_FOUND", "Question does not belong to this interview.");
  }

  if (await Answer.exists({ interviewId: interview._id, questionId: objectId(input.questionId) })) {
    throwDuplicateAnswer();
  }
  if (questionIndex !== interview.currentQuestionIndex) {
    throw new HttpError(
      409,
      "QUESTION_OUT_OF_ORDER",
      "Submit an answer for the current question or update progress before continuing.",
      { currentQuestionIndex: interview.currentQuestionIndex },
    );
  }

  let answer;
  try {
    answer = await Answer.create({
      interviewId: interview._id,
      questionId: objectId(input.questionId),
      transcript: input.transcript,
      duration: input.duration,
    });
  } catch (error) {
    if (error.code === 11000) throwDuplicateAnswer();
    throw error;
  }

  let updatedInterview;
  try {
    updatedInterview = await InterviewSession.findOneAndUpdate(
      {
        _id: interview._id,
        status: { $ne: "completed" },
        currentQuestionIndex: questionIndex,
      },
      {
        $set: {
          status: "in_progress",
          startedAt: interview.startedAt ?? new Date(),
          currentQuestionIndex: questionIndex + 1,
        },
        $pull: { skippedQuestionIds: objectId(input.questionId) },
      },
      { returnDocument: "after", runValidators: true },
    );
    if (!updatedInterview) {
      throw new HttpError(
        409,
        "PROGRESS_CHANGED",
        "Interview progress changed while the answer was being submitted. Reload the questions and try again.",
      );
    }
  } catch (error) {
    try {
      await Answer.deleteOne({ _id: answer._id });
    } catch (cleanupError) {
      console.error("Failed to remove an answer after a progress conflict:", cleanupError);
    }
    throw error;
  }

  return {
    answer: {
      id: answer._id.toString(),
      interviewId: interview._id.toString(),
      questionId: answer.questionId.toString(),
      transcript: answer.transcript,
      duration: answer.duration,
      submittedAt: answer.submittedAt,
    },
    interview: serializeInterview(updatedInterview),
  };
}

export async function updateProgress(interviewId, requestedIndex) {
  const interview = await getInterviewOrThrow(interviewId);
  if (interview.status === "completed") {
    throw new HttpError(409, "INTERVIEW_COMPLETED", "Progress cannot be changed after an interview is completed.");
  }
  if (requestedIndex > interview.totalQuestions) {
    throw new HttpError(
      400,
      "INVALID_PROGRESS",
      "currentQuestionIndex cannot exceed the number of questions.",
      { totalQuestions: interview.totalQuestions },
    );
  }
  if (requestedIndex < interview.currentQuestionIndex) {
    throw new HttpError(
      409,
      "PROGRESS_CANNOT_REGRESS",
      "Interview progress cannot move backwards.",
      { currentQuestionIndex: interview.currentQuestionIndex },
    );
  }
  if (requestedIndex > interview.currentQuestionIndex + 1) {
    throw new HttpError(
      400,
      "INVALID_PROGRESS",
      "Progress can advance by at most one question per request.",
      { currentQuestionIndex: interview.currentQuestionIndex },
    );
  }

  let skippedQuestionId;
  if (requestedIndex === interview.currentQuestionIndex + 1) {
    skippedQuestionId = interview.questions[interview.currentQuestionIndex];
    const existingAnswer = await Answer.exists({
      interviewId: interview._id,
      questionId: skippedQuestionId,
    });
    if (existingAnswer) {
      throw new HttpError(
        409,
        "QUESTION_ALREADY_ANSWERED",
        "The current question already has an answer and cannot be skipped.",
      );
    }
  }

  const update = {
    $set: {
      currentQuestionIndex: requestedIndex,
      status: "in_progress",
      startedAt: interview.startedAt ?? new Date(),
    },
  };
  if (skippedQuestionId) update.$addToSet = { skippedQuestionIds: skippedQuestionId };

  const updatedInterview = await InterviewSession.findOneAndUpdate(
    {
      _id: interview._id,
      status: { $ne: "completed" },
      currentQuestionIndex: interview.currentQuestionIndex,
    },
    update,
    { returnDocument: "after", runValidators: true },
  );
  if (!updatedInterview) {
    throw new HttpError(
      409,
      "PROGRESS_CHANGED",
      "Interview progress changed in another request. Reload the questions and try again.",
    );
  }
  return serializeInterview(updatedInterview);
}

export async function completeInterview(id) {
  const interview = await getInterviewOrThrow(id);
  if (interview.status === "completed") return serializeInterview(interview);
  if (interview.currentQuestionIndex < interview.totalQuestions) {
    throw new HttpError(
      409,
      "INTERVIEW_INCOMPLETE",
      "Answer or skip each question before completing the interview.",
      {
        currentQuestionIndex: interview.currentQuestionIndex,
        totalQuestions: interview.totalQuestions,
      },
    );
  }

  const completedAt = new Date();
  const completedInterview = await InterviewSession.findOneAndUpdate(
    {
      _id: interview._id,
      status: { $ne: "completed" },
      currentQuestionIndex: { $gte: interview.totalQuestions },
    },
    {
      $set: {
        status: "completed",
        completedAt,
        startedAt: interview.startedAt ?? interview.createdAt,
      },
    },
    { returnDocument: "after", runValidators: true },
  );
  if (completedInterview) return serializeInterview(completedInterview);

  const latestInterview = await getInterviewOrThrow(id);
  if (latestInterview.status === "completed") return serializeInterview(latestInterview);
  throw new HttpError(
    409,
    "INTERVIEW_INCOMPLETE",
    "Interview progress changed before completion. Review the current progress and try again.",
  );
}

function mean(values) {
  if (values.length === 0) return null;
  return Math.round((values.reduce((total, value) => total + value, 0) / values.length) * 10) / 10;
}

function evaluationScore(evaluation, field) {
  const scoreScale = evaluation.scoreScale
    ?? (evaluation.evaluationMethod === "heuristic_demo" ? 100 : 10);
  return Math.round((evaluation[field] * 10 / scoreScale) * 10) / 10;
}

async function buildReport(interview) {
  const answers = await Answer.find({ interviewId: interview._id })
    .sort({ submittedAt: 1 })
    .populate("questionId")
    .populate("evaluation");
  const evaluatedAnswers = answers.filter((answer) => answer.evaluation);
  if (evaluatedAnswers.length === 0) {
    throw new HttpError(
      409,
      "REPORT_NOT_READY",
      "No submitted answers have been evaluated for this interview.",
    );
  }
  if (evaluatedAnswers.length !== answers.length) {
    throw new HttpError(
      409,
      "REPORT_NOT_READY",
      "Some submitted answers still need evaluation. Retry report generation to finish the report.",
    );
  }

  const fields = [
    "technicalAccuracy",
    "relevance",
    "depth",
    "clarity",
    "communication",
  ];
  const metrics = Object.fromEntries(
    fields.map((field) => [
      field,
      mean(evaluatedAnswers.map((answer) => evaluationScore(answer.evaluation, field))),
    ]),
  );
  const evaluations = evaluatedAnswers.map((answer) => answer.evaluation);
  const uniqueText = (items) => [...new Set(items.flat())].slice(0, 8);
  const overallScore = mean(evaluations.map((item) => evaluationScore(item, "overallScore")));
  const topicScores = new Map();
  for (const answer of evaluatedAnswers) {
    const topic = answer.questionId.topic;
    if (!topicScores.has(topic)) topicScores.set(topic, []);
    topicScores.get(topic).push(evaluationScore(answer.evaluation, "overallScore"));
  }
  const scoreFields = [
    ["technicalAccuracy", "technical accuracy"],
    ["relevance", "relevance"],
    ["depth", "depth"],
    ["clarity", "clarity"],
    ["communication", "communication"],
  ];
  const strongestDimension = scoreFields.reduce((best, current) =>
    metrics[current[0]] > metrics[best[0]] ? current : best,
  );
  const growthDimension = scoreFields.reduce((weakest, current) =>
    metrics[current[0]] < metrics[weakest[0]] ? current : weakest,
  );
  const recommendations = uniqueText(evaluations.map((item) => item.improvements));
  for (const concept of uniqueText(evaluations.map((item) => item.missingConcepts))) {
    if (recommendations.length >= 8) break;
    recommendations.push(`Review ${concept} and practice explaining it in a relevant example.`);
  }
  if (recommendations.length === 0) {
    recommendations.push("Continue practicing with new questions and concrete examples.");
  }
  const methods = [...new Set(evaluations.map((item) => item.evaluationMethod))];
  const startedAt = interview.startedAt ?? interview.createdAt;
  const completedAt = interview.completedAt;
  const durationSeconds = startedAt && completedAt
    ? Math.max(0, Math.floor((completedAt.getTime() - startedAt.getTime()) / 1000))
    : null;

  return {
    interview: {
      id: interview._id.toString(),
      targetRole: interview.targetRole,
      selectedTopics: interview.selectedTopics,
      difficulty: interview.difficulty,
      totalQuestions: interview.totalQuestions,
      status: interview.status,
      startedAt,
      completedAt,
      durationSeconds,
      answeredQuestionCount: answers.length,
      skippedQuestionCount: interview.skippedQuestionIds.length,
    },
    overallScore,
    metrics,
    strengths: uniqueText(evaluations.map((item) => item.strengths)),
    improvements: uniqueText(evaluations.map((item) => item.improvements)),
    recommendedTopics: [...topicScores.entries()]
      .map(([topic, scores]) => ({ topic, score: mean(scores) }))
      .sort((left, right) => left.score - right.score)
      .slice(0, 3),
    summary: `Across ${evaluatedAnswers.length} evaluated answers, your average score was ${overallScore}/10. Your strongest area was ${strongestDimension[1]} (${metrics[strongestDimension[0]]}/10); ${growthDimension[1]} is the clearest opportunity to improve (${metrics[growthDimension[0]]}/10).`,
    recommendations,
    feedback: "Each answer score is the rounded weighted average of technical accuracy (30%), relevance (25%), depth (20%), clarity (15%), and communication (10%). The interview score is the arithmetic mean of submitted-answer scores; skipped questions are excluded. Scores are on a 0–10 scale.",
    evaluationMethod: methods.length === 1 ? methods[0] : "mixed",
    questionFeedback: evaluatedAnswers.map((answer) => ({
      questionId: answer.questionId._id.toString(),
      questionText: answer.questionId.questionText,
      topic: answer.questionId.topic,
      transcript: answer.transcript,
      duration: answer.duration,
      submittedAt: answer.submittedAt,
      evaluation: {
        technicalAccuracy: evaluationScore(answer.evaluation, "technicalAccuracy"),
        relevance: evaluationScore(answer.evaluation, "relevance"),
        depth: evaluationScore(answer.evaluation, "depth"),
        clarity: evaluationScore(answer.evaluation, "clarity"),
        communication: evaluationScore(answer.evaluation, "communication"),
        overallScore: evaluationScore(answer.evaluation, "overallScore"),
        strengths: answer.evaluation.strengths,
        missingConcepts: answer.evaluation.missingConcepts ?? [],
        technicalMistakes: answer.evaluation.technicalMistakes ?? [],
        improvements: answer.evaluation.improvements,
        feedback: answer.evaluation.feedback,
        improvedAnswer: answer.evaluation.improvedAnswer ?? "",
        evaluationMethod: answer.evaluation.evaluationMethod,
      },
    })),
    evaluatedAnswerCount: evaluatedAnswers.length,
    generatedAt: evaluations.reduce(
      (latest, evaluation) => (evaluation.updatedAt > latest ? evaluation.updatedAt : latest),
      evaluations[0].updatedAt,
    ),
  };
}

export async function evaluateInterview(id) {
  const interview = await getInterviewOrThrow(id);
  if (interview.status !== "completed") {
    throw new HttpError(409, "INTERVIEW_NOT_COMPLETED", "Complete the interview before generating its report.");
  }

  const answers = await Answer.find({ interviewId: interview._id })
    .sort({ submittedAt: 1 })
    .populate("questionId")
    .populate("evaluation");
  if (answers.length === 0) {
    throw new HttpError(409, "NO_ANSWERS", "At least one submitted answer is required to generate a report.");
  }

  const pendingAnswers = answers.filter(
    (answer) => !answer.evaluation || typeof answer.evaluation.overallScore !== "number",
  );
  let nextIndex = 0;
  let firstFailure;
  const worker = async () => {
    while (!firstFailure) {
      const answer = pendingAnswers[nextIndex];
      nextIndex += 1;
      if (!answer) return;

      try {
        if (!answer.questionId?.questionText) {
          throw new HttpError(
            500,
            "QUESTION_DATA_UNAVAILABLE",
            "A question needed for answer evaluation could not be loaded.",
          );
        }
        const result = await evaluateAnswer({
          questionText: answer.questionId.questionText,
          transcript: answer.transcript,
          targetRole: interview.targetRole,
          topic: answer.questionId.topic,
          difficulty: answer.questionId.difficulty,
          expectedConcepts: answer.questionId.expectedConcepts,
        });
        let evaluation;
        try {
          evaluation = await Evaluation.create({
            answerId: answer._id,
            interviewId: interview._id,
            ...result,
          });
        } catch (error) {
          if (error.code !== 11000) throw error;
          evaluation = await Evaluation.findOne({ answerId: answer._id });
          if (!evaluation) throw error;
        }
        answer.evaluation = evaluation._id;
        await answer.save();
      } catch (error) {
        firstFailure ??= error;
      }
    }
  };

  await Promise.all(
    Array.from(
      { length: Math.min(MAX_CONCURRENT_EVALUATIONS, pendingAnswers.length) },
      worker,
    ),
  );
  if (firstFailure) throw firstFailure;

  const evaluated = await Answer.find({ interviewId: interview._id }).populate("evaluation");
  interview.overallScore = mean(
    evaluated.map((answer) => evaluationScore(answer.evaluation, "overallScore")),
  );
  await interview.save();
  return buildReport(interview);
}

export async function getInterviewReport(id) {
  const interview = await getInterviewOrThrow(id);
  if (interview.status !== "completed") {
    throw new HttpError(409, "INTERVIEW_NOT_COMPLETED", "Complete the interview before retrieving its report.");
  }
  return buildReport(interview);
}
