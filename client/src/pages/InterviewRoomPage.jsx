import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  Clock3,
  LoaderCircle,
  Mic2,
  RotateCcw,
  ShieldAlert,
  SkipForward,
  Square,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { apiRequest } from "../api/client.js";
import { Card, ErrorState, SampleNotice } from "../components/ui.jsx";
import useSpeechRecognition from "../hooks/useSpeechRecognition.js";
import useSpeechSynthesis from "../hooks/useSpeechSynthesis.js";

const waveformBars = [16, 27, 20, 36, 23, 31, 17, 39, 25, 33, 19, 28, 15, 35, 22, 30, 17, 38, 24, 32, 18, 27, 14, 34, 21, 29, 16, 36, 22, 30, 18, 25, 15, 33, 20];

const statusLabels = {
  ready: "READY",
  connecting: "CONNECTING MICROPHONE",
  speaking: "INTERVIEWER SPEAKING",
  listening: "LISTENING",
  processing: "PROCESSING",
  answer_submitted: "ANSWER SAVED",
  error: "ACTION NEEDED",
};

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

export default function InterviewRoomPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const recognition = useSpeechRecognition();
  const speech = useSpeechSynthesis();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [interview, setInterview] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [roomState, setRoomState] = useState("ready");
  const [notice, setNotice] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [reportError, setReportError] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [recordingStartedAt, setRecordingStartedAt] = useState(null);
  const recordingStartedAtRef = useRef(null);
  const activeQuestionId = questions[currentIndex]?.id;
  const autoSpokenQuestions = useRef(new Set());
  const requestLock = useRef(false);
  const elapsedTimer = useRef(null);
  const transcript = recognition.transcript;
  const visibleTranscript = [transcript, recognition.interimTranscript].filter(Boolean).join(" ");
  const currentQuestion = questions[currentIndex];
  const topicList = interview?.selectedTopics ?? [];
  const questionCount = questions.length || interview?.totalQuestions || 0;
  const answerDuration = recordingStartedAtRef.current
    ? Math.min(7200, Math.max(0, Math.floor((Date.now() - recordingStartedAtRef.current) / 1000)))
    : elapsedSeconds;

  const stopActivities = useCallback(() => {
    speech.stop();
    recognition.abort();
    recordingStartedAtRef.current = null;
    setRecordingStartedAt(null);
    window.clearInterval(elapsedTimer.current);
  }, [recognition.abort, speech.stop]);

  const loadSession = useCallback(async (signal) => {
    const [sessionData, questionData] = await Promise.all([
      apiRequest(`/api/interviews/${id}`, { signal }),
      apiRequest(`/api/interviews/${id}/questions`, { signal }),
    ]);
    let sessionDetails = sessionData.interview;
    if (sessionDetails.status === "created") {
      const started = await apiRequest(`/api/interviews/${id}/progress`, {
        method: "PATCH",
        body: { currentQuestionIndex: questionData.currentQuestionIndex },
        signal,
      });
      sessionDetails = started.interview;
    }
    const questionDetails = questionData.questions;
    setInterview(sessionDetails);
    setQuestions(questionDetails);
    setCurrentIndex(questionData.currentQuestionIndex);
    setIsCompleted(sessionDetails.status === "completed");
    if (sessionDetails.status === "completed") {
      setRoomState("answer_submitted");
      if (sessionDetails.answers?.length > 0) {
        try {
          await apiRequest(`/api/interviews/${id}/report`, { signal });
        } catch (error) {
          if (error.name === "AbortError") throw error;
          setReportError(error.message);
          setNotice("Your interview is complete, but the report is not ready yet. You can retry evaluation.");
        }
      }
    }
  }, [id]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");
    setInterview(null);
    setQuestions([]);
    setCurrentIndex(0);
    setIsCompleted(false);
    setReportError("");
    loadSession(controller.signal)
      .catch((error) => {
        if (error.name !== "AbortError") setLoadError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id, loadSession]);

  useEffect(() => {
    if (!activeQuestionId || isCompleted || loading || autoSpokenQuestions.current.has(activeQuestionId)) return;
    autoSpokenQuestions.current.add(activeQuestionId);
    if (speech.speak(currentQuestion.questionText)) setRoomState("speaking");
  }, [activeQuestionId, currentQuestion, isCompleted, loading, speech.speak]);

  useEffect(() => {
    if (speech.isSpeaking) setRoomState("speaking");
    else setRoomState((state) => state === "speaking" ? "ready" : state);
  }, [speech.isSpeaking]);

  useEffect(() => {
    if (recognition.isListening) setRoomState("listening");
    else setRoomState((state) => state === "listening" ? "ready" : state);
  }, [recognition.isListening]);

  useEffect(() => {
    if (!recordingStartedAt) return undefined;
    elapsedTimer.current = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - recordingStartedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(elapsedTimer.current);
  }, [recordingStartedAt]);

  useEffect(() => () => {
    window.clearInterval(elapsedTimer.current);
    speech.stop();
    recognition.abort();
  }, [id, recognition.abort, speech.stop]);

  const showActionError = useCallback((message) => {
    setNotice(message);
    setRoomState("error");
  }, []);

  const moveToQuestion = useCallback((nextIndex, nextQuestions = questions) => {
    recognition.resetTranscript();
    recordingStartedAtRef.current = null;
    setRecordingStartedAt(null);
    setElapsedSeconds(0);
    setNotice("");
    speech.clearError();
    setQuestions(nextQuestions);
    setCurrentIndex(nextIndex);
    setRoomState("ready");
  }, [questions, recognition.resetTranscript, speech.clearError]);

  const completeAndEvaluate = useCallback(async (answeredCount) => {
    if (requestLock.current) return;
    requestLock.current = true;
    setIsProcessing(true);
    setRoomState("processing");
    setReportError("");
    stopActivities();
    let completionSucceeded = false;
    try {
      const completion = await apiRequest(`/api/interviews/${id}/complete`, { method: "POST" });
      completionSucceeded = true;
      setInterview((current) => ({ ...current, ...completion.interview }));
      setIsCompleted(true);
      if (answeredCount === 0) {
        setNotice("Interview completed. No answers were submitted, so there is no performance report to generate.");
        setRoomState("answer_submitted");
        return;
      }
      const result = await apiRequest(`/api/interviews/${id}/evaluate`, { method: "POST" });
      if (result.report) navigate(`/report/${id}`);
    } catch (error) {
      if (completionSucceeded) {
        setReportError(error.message);
        setNotice("Your interview is complete. The report could not be generated yet.");
      } else {
        setNotice(error.message);
      }
      setRoomState("error");
    } finally {
      requestLock.current = false;
      setIsProcessing(false);
    }
  }, [id, navigate, stopActivities]);

  async function startRecording() {
    if (speech.isSpeaking) speech.stop();
    recognition.clearError();
    speech.clearError();
    setNotice("");
    const started = await recognition.start();
    if (started) {
      const startedAt = Date.now();
      recordingStartedAtRef.current = startedAt;
      setRecordingStartedAt(startedAt);
      setElapsedSeconds(0);
      setRoomState("listening");
    } else if (recognition.error) {
      setRoomState("error");
    }
  }

  function stopRecording() {
    recognition.stop();
    if (recordingStartedAtRef.current) {
      setElapsedSeconds(Math.floor((Date.now() - recordingStartedAtRef.current) / 1000));
    }
    recordingStartedAtRef.current = null;
    setRecordingStartedAt(null);
    setRoomState("ready");
  }

  function repeatQuestion() {
    stopRecording();
    speech.stop();
    speech.clearError();
    if (speech.speak(currentQuestion?.questionText)) setRoomState("speaking");
    else if (speech.error) setRoomState("error");
  }

  async function refreshProgress() {
    const questionData = await apiRequest(`/api/interviews/${id}/questions`);
    setQuestions(questionData.questions);
    setCurrentIndex(questionData.currentQuestionIndex);
    return questionData;
  }

  async function submitAnswer() {
    if (requestLock.current || !currentQuestion) return;
    const answerText = [recognition.transcript, recognition.interimTranscript].filter(Boolean).join(" ").trim();
    if (!answerText) {
      showActionError("Add or record an answer before submitting.");
      return;
    }

    requestLock.current = true;
    setIsProcessing(true);
    setRoomState("processing");
    setNotice("");
    speech.stop();
    recognition.stop();
    recognition.updateTranscript(answerText);
    const questionIndex = currentIndex;
    try {
      const result = await apiRequest(`/api/interviews/${id}/answers`, {
        method: "POST",
        body: {
          questionId: currentQuestion.id,
          transcript: answerText,
          duration: answerDuration,
        },
      });
      const nextIndex = result.interview.currentQuestionIndex;
      const nextQuestions = questions.map((question, index) =>
        index === questionIndex ? { ...question, isAnswered: true } : question,
      );
      setNotice("Answer saved.");
      recordingStartedAtRef.current = null;
      setRecordingStartedAt(null);
      setElapsedSeconds(0);
      recognition.resetTranscript();
      if (nextIndex >= questionCount) {
        setQuestions(nextQuestions);
        setCurrentIndex(nextIndex);
        setRoomState("answer_submitted");
        requestLock.current = false;
        setIsProcessing(false);
        const answeredCount = nextQuestions.filter((question) => question.isAnswered).length;
        await completeAndEvaluate(answeredCount);
        return;
      }
      moveToQuestion(nextIndex, nextQuestions);
      setNotice("Answer saved.");
    } catch (error) {
      let confirmedProgress;
      try {
        confirmedProgress = await refreshProgress();
      } catch (refreshError) {
        showActionError(
          refreshError.name === "AbortError"
            ? error.message
            : `${error.message} We could not confirm whether the answer was saved. Your transcript is still here; refresh progress before retrying.`,
        );
        return;
      }

      const refreshedQuestion = confirmedProgress.questions[questionIndex];
      if (refreshedQuestion?.isAnswered || confirmedProgress.currentQuestionIndex > questionIndex) {
        recognition.resetTranscript();
        recordingStartedAtRef.current = null;
        setRecordingStartedAt(null);
        setElapsedSeconds(0);
        setNotice("The answer was saved, but the connection was interrupted. Interview progress has been refreshed.");
        setRoomState("answer_submitted");
        if (confirmedProgress.currentQuestionIndex >= questionCount) {
          requestLock.current = false;
          setIsProcessing(false);
          await completeAndEvaluate(
            confirmedProgress.questions.filter((question) => question.isAnswered).length,
          );
        }
      } else {
        showActionError(`${error.message} Your transcript is still here; you can retry submission.`);
      }
    } finally {
      requestLock.current = false;
      setIsProcessing(false);
    }
  }

  async function skipQuestion() {
    if (requestLock.current || !currentQuestion) return;
    if (visibleTranscript.trim() && !window.confirm("Skip this question? Its unsaved transcript will be discarded; submitted answers will be kept.")) return;
    requestLock.current = true;
    setIsProcessing(true);
    setRoomState("processing");
    stopActivities();
    try {
      const result = await apiRequest(`/api/interviews/${id}/progress`, {
        method: "PATCH",
        body: { currentQuestionIndex: currentIndex + 1 },
      });
      const nextQuestions = questions.map((question, index) =>
        index === currentIndex ? { ...question, isSkipped: true } : question,
      );
      const nextIndex = result.interview.currentQuestionIndex;
      const answeredCount = nextQuestions.filter((question) => question.isAnswered).length;
      if (nextIndex >= questionCount) {
        setQuestions(nextQuestions);
        setCurrentIndex(nextIndex);
        requestLock.current = false;
        setIsProcessing(false);
        await completeAndEvaluate(answeredCount);
        return;
      }
      moveToQuestion(nextIndex, nextQuestions);
      setNotice("Question skipped. Your saved answers are unchanged.");
    } catch (error) {
      showActionError(error.message);
    } finally {
      requestLock.current = false;
      setIsProcessing(false);
    }
  }

  async function endInterview() {
    if (requestLock.current || isCompleted) return;
    const remaining = questionCount - currentIndex;
    const hasDraft = Boolean(visibleTranscript.trim());
    const confirmed = window.confirm(
      remaining > 0
        ? `End this interview now? ${remaining} remaining ${remaining === 1 ? "question will" : "questions will"} be skipped.${hasDraft ? " The current unsaved transcript will be discarded." : ""} Your saved answers will be kept.`
        : "End this interview and generate your report?",
    );
    if (!confirmed) return;

    stopActivities();
    requestLock.current = true;
    setIsProcessing(true);
    setRoomState("processing");
    let progress = currentIndex;
    try {
      while (progress < questionCount) {
        const result = await apiRequest(`/api/interviews/${id}/progress`, {
          method: "PATCH",
          body: { currentQuestionIndex: progress + 1 },
        });
        progress = result.interview.currentQuestionIndex;
      }
      const latest = await refreshProgress();
      const answeredCount = latest.questions.filter((question) => question.isAnswered).length;
      requestLock.current = false;
      setIsProcessing(false);
      await completeAndEvaluate(answeredCount);
    } catch (error) {
      try {
        await refreshProgress();
      } catch {
        setNotice(`${error.message} Previously submitted answers remain saved.`);
      }
      showActionError(`${error.message} Previously submitted answers remain saved.`);
    } finally {
      requestLock.current = false;
      setIsProcessing(false);
    }
  }

  async function retryReport() {
    if (requestLock.current) return;
    requestLock.current = true;
    setIsProcessing(true);
    setRoomState("processing");
    try {
      await apiRequest(`/api/interviews/${id}/evaluate`, { method: "POST" });
      navigate(`/report/${id}`);
    } catch (error) {
      setReportError(error.message);
      showActionError(error.message);
    } finally {
      requestLock.current = false;
      setIsProcessing(false);
    }
  }

  if (loading) {
    return <div className="content-page"><div className="room-loading"><LoaderCircle size={20} className="button-spinner" /> Loading your interview…</div></div>;
  }

  if (loadError || !interview) {
    return (
      <div className="content-page">
        <ErrorState
          title="Interview unavailable"
          description={loadError || "The requested interview session could not be loaded."}
          action={<Link className="button button-secondary" to="/setup"><ArrowLeft size={14} /> Set up an interview</Link>}
        />
      </div>
    );
  }

  const status = isProcessing
    ? "processing"
    : recognition.isStarting
      ? "connecting"
    : recognition.isListening
      ? "listening"
      : speech.isSpeaking
        ? "speaking"
        : recognition.error || speech.error || roomState === "error"
          ? "error"
          : roomState;
  const statusMessage = recognition.error || speech.error || notice;
  const answeredCount = questions.filter((question) => question.isAnswered).length;
  const completionPercent = questionCount
    ? Math.min(100, Math.round(((isCompleted ? currentIndex : currentIndex + 1) / questionCount) * 100))
    : 0;
  const isAnswerEntryDisabled = isProcessing || isCompleted || !currentQuestion;
  const transcriptPlaceholder = recognition.supported
    ? "Start recording or type your answer here…"
    : "Speech recognition is unavailable in this browser. Type your answer here…";

  return (
    <div className="content-page room-page">
      <div className="room-topline">
        <Link className="back-crumb" to="/"><ArrowLeft size={14} /> Dashboard</Link>
        <div className="room-session-meta"><span className={`room-preview-dot room-state-dot is-${status}`} /> {statusLabels[status] ?? "READY"} <span className="room-meta-separator">·</span> {interview.id}</div>
      </div>
      <div className="room-header">
        <div>
          <div className="page-eyebrow">PRACTICE ROOM <span className="eyebrow-separator">/</span> {interview.targetRole.toUpperCase()}</div>
          <h1 className="page-title">{isCompleted ? "Your interview is complete" : "Your interview is ready"}<span className="title-period">.</span></h1>
          <p className="page-description">Take a breath, take your time, and focus on one question at a time.</p>
        </div>
        <div className="room-tags"><span>{interview.difficulty} difficulty</span><span>{topicList.length} focus areas</span></div>
      </div>
      <SampleNotice>
        Questions come from the local mock provider. Saved answers are evaluated by the server-configured provider when you complete the session.
      </SampleNotice>

      {statusMessage && (
        <div className={`room-state-message ${status === "error" || recognition.error || speech.error ? "is-error" : "is-success"}`} role={status === "error" ? "alert" : "status"}>
          {status === "error" || recognition.error || speech.error ? <CircleAlert size={15} /> : <Check size={15} />}
          <span>{statusMessage}</span>
        </div>
      )}

      {isCompleted && !reportError ? (
        <Card className="room-complete-card">
          <div className="room-complete-icon"><Check size={22} /></div>
          <span className="card-eyebrow">SESSION COMPLETE</span>
          <h2>Nice work showing up.</h2>
          <p>{answeredCount > 0 ? "Your answers were evaluated and your performance report is ready." : "You completed the session without submitting answers, so there is no report to show."}</p>
          {answeredCount > 0 && <Link className="button button-primary" to={`/report/${id}`}>View performance report <ArrowRight size={14} /></Link>}
          <Link className="button button-quiet" to="/">Return to dashboard</Link>
        </Card>
      ) : (
        <div className="room-layout">
          <section className="room-main-column">
            <Card className="question-card">
              <div className="question-card-top">
                <div><span className="card-eyebrow">QUESTION {String(currentIndex + 1).padStart(2, "0")} <span className="question-total">/ {String(questionCount).padStart(2, "0")}</span></span><h2>{currentQuestion?.topic ?? "Interview question"}</h2></div>
                <span className="timer-chip"><Clock3 size={14} /> {formatTime(elapsedSeconds)} <span>{recognition.isListening ? "REC" : "TIME"}</span></span>
              </div>
              <div className="question-progress" aria-label={`Question ${Math.min(currentIndex + 1, questionCount)} of ${questionCount}`}><span style={{ width: `${questionCount ? (Math.min(currentIndex + 1, questionCount) / questionCount) * 100 : 0}%` }} /></div>
              <p className="question-text">{currentQuestion?.questionText ?? "Loading question…"}</p>
              <div className="question-controls">
                <button className="button button-secondary" type="button" onClick={repeatQuestion} disabled={isAnswerEntryDisabled || isProcessing}><RotateCcw size={14} /> Repeat question</button>
                {speech.isSpeaking && <button className="button button-quiet" type="button" onClick={() => { speech.stop(); setRoomState("ready"); }}><Square size={13} /> Stop audio</button>}
                <button className="button button-quiet" type="button" onClick={skipQuestion} disabled={isAnswerEntryDisabled || isProcessing}><SkipForward size={14} /> Skip question <ArrowRight size={14} /></button>
                <span className="controls-hint">{speech.supported ? "Question audio via browser speech" : "Read the question on screen"}</span>
              </div>
            </Card>

            <Card className="recording-card">
              <div className="recording-heading">
                <div><span className="card-eyebrow">YOUR RESPONSE</span><h2>{recognition.isListening ? "Go ahead, we’re listening" : "Whenever you’re ready"}</h2></div>
                <div className={`recording-status ${recognition.isListening ? "is-active" : ""}`}><span /> {recognition.isListening ? "LISTENING" : recognition.isStarting ? "CONNECTING" : "NOT RECORDING"}</div>
              </div>
              <div className="waveform-wrap" aria-label={recognition.isListening ? "Decorative listening indicator, not an audio level meter" : "Decorative waveform"}>
                <div className={`waveform ${recognition.isListening ? "is-animated" : ""}`} aria-hidden="true">
                  {waveformBars.map((height, index) => <span key={index} style={{ height: `${height}px`, animationDelay: `${index * 35}ms` }} />)}
                </div>
                <div className="waveform-time"><span>{formatTime(elapsedSeconds)}</span><span>{recognition.isListening ? "LISTENING INDICATOR · NOT AN AUDIO METER" : "DECORATIVE INDICATOR"}</span><span>{formatTime(elapsedSeconds)}</span></div>
              </div>
              <button className={`mic-button ${recognition.isListening ? "is-recording" : ""}`} type="button" onClick={recognition.isListening ? stopRecording : startRecording} disabled={isAnswerEntryDisabled || isProcessing || recognition.isStarting || (!recognition.supported && recognition.supportChecked)} aria-label={recognition.isListening ? "Stop recording" : "Start recording"}>
                {recognition.isListening ? <Square size={19} /> : <Mic2 size={22} />}
              </button>
              <p className="mic-caption">{recognition.supported ? recognition.isListening ? "Speak naturally; you can edit the transcript before submitting." : "Microphone access is requested when you start recording." : "Speech recognition is unsupported; use the text field below."}</p>
              <div className="recording-actions">
                <button className="button button-secondary" type="button" onClick={startRecording} disabled={isAnswerEntryDisabled || isProcessing || recognition.isListening || recognition.isStarting || !recognition.supported}><Mic2 size={14} /> {recognition.isStarting ? "Connecting…" : "Start recording"}</button>
                <button className="button button-secondary" type="button" onClick={stopRecording} disabled={isAnswerEntryDisabled || isProcessing || !recognition.isListening}><Square size={13} /> Stop recording</button>
              </div>
            </Card>

            <Card className="transcript-card">
              <div className="transcript-heading"><div><span className="card-eyebrow">ANSWER TRANSCRIPT</span><h2>Your answer, in words</h2></div><span className="transcript-empty-tag">{recognition.isListening ? "LIVE TRANSCRIPT" : "EDITABLE TEXT"}</span></div>
              <textarea
                className="answer-transcript-input"
                aria-label="Editable answer transcript"
                value={visibleTranscript}
                onChange={(event) => recognition.updateTranscript(event.target.value)}
                placeholder={transcriptPlaceholder}
                disabled={isAnswerEntryDisabled || isProcessing || recognition.isListening}
                rows={5}
              />
              <div className="transcript-actions">
                <button className="text-button" type="button" onClick={() => { recognition.resetTranscript(); setNotice(""); }} disabled={isAnswerEntryDisabled || isProcessing || !visibleTranscript}>Clear response</button>
                <button className="button button-primary" type="button" onClick={submitAnswer} disabled={isAnswerEntryDisabled || isProcessing || recognition.isListening || recognition.isStarting || !visibleTranscript.trim()}>{isProcessing ? <><LoaderCircle className="button-spinner" size={14} /> Saving…</> : <>Submit answer <ArrowRight size={14} /></>}</button>
              </div>
            </Card>
          </section>

          <aside className="room-side-column">
            <Card className="room-progress-card">
              <div className="card-eyebrow">SESSION PROGRESS</div>
              <div className="room-progress-value"><strong>{String(Math.min(currentIndex + (isCompleted ? 0 : 1), questionCount)).padStart(2, "0")}</strong><span>/ {String(questionCount).padStart(2, "0")}</span></div>
              <div className="room-progress-track"><span style={{ width: `${completionPercent}%` }} /></div>
              <p>{answeredCount} {answeredCount === 1 ? "answer saved" : "answers saved"} · {questions.filter((question) => question.isSkipped).length} skipped</p>
              <div className="summary-divider" />
              <div className="room-detail"><span>Target role</span><strong>{interview.targetRole}</strong></div>
              <div className="room-detail"><span>Difficulty</span><strong>{interview.difficulty}</strong></div>
              <div className="room-detail"><span>Focus areas</span><strong>{topicList.join(", ")}</strong></div>
            </Card>
            <div className="room-notice"><ShieldAlert size={16} /><div><strong>Your answers are saved as you go</strong><p>Speech recognition runs in your browser. Only the transcript you submit is sent to the interview API.</p></div></div>
            {reportError && <div className="room-report-error" role="alert"><CircleAlert size={15} /><span>{reportError}</span><button className="button button-secondary" type="button" onClick={retryReport} disabled={isProcessing}><RotateCcw size={14} /> Retry report</button></div>}
            <button className="button button-secondary room-end" type="button" onClick={endInterview} disabled={isProcessing || isCompleted}>End interview</button>
            <Link className="button button-quiet room-exit" to="/">Leave room <ArrowLeft size={14} /></Link>
          </aside>
        </div>
      )}
    </div>
  );
}
