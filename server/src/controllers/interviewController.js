import * as interviewService from "../services/interviewService.js";
import {
  validateAnswerBody,
  validateCreateInterview,
  validateObjectId,
  validatePagination,
  validateProgressBody,
} from "../validators/interviewValidators.js";

export async function createInterview(request, response) {
  const input = validateCreateInterview(request.body);
  const interview = await interviewService.createInterview(input);
  response.status(201).json({ success: true, data: { interview } });
}

export async function listInterviews(request, response) {
  const pagination = validatePagination(request.query);
  const result = await interviewService.listInterviews(pagination);
  response.json({ success: true, data: result });
}

export async function getInterview(request, response) {
  const id = validateObjectId(request.params.id);
  const interview = await interviewService.getInterview(id);
  response.json({ success: true, data: { interview } });
}

export async function getInterviewQuestions(request, response) {
  const id = validateObjectId(request.params.id);
  const result = await interviewService.getInterviewQuestions(id);
  response.json({ success: true, data: result });
}

export async function submitAnswer(request, response) {
  const id = validateObjectId(request.params.id, "interviewId");
  const input = validateAnswerBody(request.body);
  const result = await interviewService.submitAnswer(id, input);
  response.status(201).json({ success: true, data: result });
}

export async function updateProgress(request, response) {
  const id = validateObjectId(request.params.id, "interviewId");
  const { currentQuestionIndex } = validateProgressBody(request.body);
  const interview = await interviewService.updateProgress(id, currentQuestionIndex);
  response.json({ success: true, data: { interview } });
}

export async function completeInterview(request, response) {
  const id = validateObjectId(request.params.id, "interviewId");
  const interview = await interviewService.completeInterview(id);
  response.json({ success: true, data: { interview } });
}

export async function evaluateInterview(request, response) {
  const id = validateObjectId(request.params.id, "interviewId");
  const report = await interviewService.evaluateInterview(id);
  response.json({ success: true, data: { report } });
}

export async function getInterviewReport(request, response) {
  const id = validateObjectId(request.params.id, "interviewId");
  const report = await interviewService.getInterviewReport(id);
  response.json({ success: true, data: { report } });
}
