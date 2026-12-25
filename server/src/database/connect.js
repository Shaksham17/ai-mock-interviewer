import mongoose from "mongoose";
import Answer from "../models/Answer.js";
import Evaluation from "../models/Evaluation.js";
import InterviewSession from "../models/InterviewSession.js";
import Question from "../models/Question.js";
import {
  mongoServerSelectionTimeoutMs,
  mongoUri,
  requestTimeoutMs,
} from "../config/env.js";

let connectionPromise;

export async function connectDatabase() {
  if (!mongoUri) {
    console.info("MONGODB_URI is not set; interview APIs will return 503.");
    return false;
  }

  if (connectionPromise) return connectionPromise;
  if (mongoose.connection.readyState === 1) return true;

  connectionPromise = (async () => {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: mongoServerSelectionTimeoutMs,
      connectTimeoutMS: mongoServerSelectionTimeoutMs,
      socketTimeoutMS: requestTimeoutMs,
    });
    await Promise.all([
      Answer.init(),
      Evaluation.init(),
      InterviewSession.init(),
      Question.init(),
    ]);
    console.info("Connected to MongoDB.");
    return true;
  })();

  try {
    return await connectionPromise;
  } finally {
    connectionPromise = undefined;
  }
}

export function getDatabaseStatus() {
  return {
    configured: Boolean(mongoUri),
    connected: mongoose.connection.readyState === 1,
  };
}
