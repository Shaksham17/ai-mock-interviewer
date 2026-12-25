import mongoose from "mongoose";

const { Schema, model } = mongoose;

const answerSchema = new Schema(
  {
    interviewId: {
      type: Schema.Types.ObjectId,
      ref: "InterviewSession",
      required: true,
      index: true,
    },
    questionId: {
      type: Schema.Types.ObjectId,
      ref: "Question",
      required: true,
    },
    transcript: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 20_000,
    },
    duration: {
      type: Number,
      required: true,
      min: 0,
      max: 7_200,
    },
    evaluation: {
      type: Schema.Types.ObjectId,
      ref: "Evaluation",
      default: null,
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true },
);

answerSchema.index(
  { interviewId: 1, questionId: 1 },
  { unique: true, name: "unique_answer_per_interview_question" },
);

export default model("Answer", answerSchema);
