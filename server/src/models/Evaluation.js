import mongoose from "mongoose";

const { Schema, model } = mongoose;

const scoreSchema = {
  type: Number,
  required: true,
  min: 0,
  max: 10,
};

const evaluationSchema = new Schema(
  {
    answerId: {
      type: Schema.Types.ObjectId,
      ref: "Answer",
      required: true,
      unique: true,
    },
    interviewId: {
      type: Schema.Types.ObjectId,
      ref: "InterviewSession",
      required: true,
      index: true,
    },
    technicalAccuracy: scoreSchema,
    relevance: scoreSchema,
    depth: scoreSchema,
    clarity: scoreSchema,
    communication: scoreSchema,
    overallScore: scoreSchema,
    strengths: {
      type: [{ type: String, trim: true, maxlength: 500 }],
      default: [],
    },
    missingConcepts: {
      type: [{ type: String, trim: true, maxlength: 500 }],
      default: [],
    },
    technicalMistakes: {
      type: [{ type: String, trim: true, maxlength: 500 }],
      default: [],
    },
    improvements: {
      type: [{ type: String, trim: true, maxlength: 500 }],
      default: [],
    },
    feedback: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    improvedAnswer: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },
    scoreScale: {
      type: Number,
      enum: [10, 100],
    },
    evaluationMethod: {
      type: String,
      enum: ["heuristic_demo", "gemini"],
      default: "heuristic_demo",
      required: true,
    },
  },
  { timestamps: true },
);

export default model("Evaluation", evaluationSchema);
