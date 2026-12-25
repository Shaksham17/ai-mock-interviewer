import mongoose from "mongoose";

const { Schema, model } = mongoose;

const interviewSessionSchema = new Schema(
  {
    candidateName: {
      type: String,
      trim: true,
      maxlength: 100,
      default: null,
    },
    targetRole: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    selectedTopics: {
      type: [{ type: String, trim: true, maxlength: 60 }],
      required: true,
      validate: {
        validator: (topics) => topics.length > 0 && new Set(topics).size === topics.length,
        message: "Choose at least one unique topic.",
      },
    },
    difficulty: {
      type: String,
      required: true,
      enum: ["Easy", "Medium", "Hard"],
    },
    totalQuestions: {
      type: Number,
      required: true,
      enum: [5, 10, 15],
    },
    questions: {
      type: [{ type: Schema.Types.ObjectId, ref: "Question" }],
      required: true,
      validate: {
        validator: (questions) => questions.length > 0,
        message: "An interview must have at least one question.",
      },
    },
    currentQuestionIndex: {
      type: Number,
      min: 0,
      default: 0,
    },
    skippedQuestionIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "Question" }],
      default: [],
    },
    status: {
      type: String,
      enum: ["created", "in_progress", "completed"],
      default: "created",
      required: true,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    overallScore: {
      type: Number,
      min: 0,
      max: 10,
      default: null,
    },
  },
  { timestamps: { createdAt: true, updatedAt: true } },
);

interviewSessionSchema.index({ createdAt: -1 });

export default model("InterviewSession", interviewSessionSchema);
