import mongoose from "mongoose";

const { Schema, model } = mongoose;

const questionSchema = new Schema(
  {
    questionText: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    topic: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    difficulty: {
      type: String,
      required: true,
      enum: ["Easy", "Medium", "Hard"],
    },
    expectedConcepts: {
      type: [{ type: String, trim: true, maxlength: 100 }],
      default: [],
    },
  },
  { timestamps: true },
);

export default model("Question", questionSchema);
