import { useCallback, useEffect, useRef, useState } from "react";

function recognitionErrorMessage(code) {
  if (code === "not-allowed" || code === "service-not-allowed" || code === "security") {
    return "Microphone permission was denied. Allow microphone access in browser settings, or type your answer instead.";
  }
  if (code === "audio-capture") {
    return "No usable microphone was found. Connect a microphone or type your answer instead.";
  }
  if (code === "no-speech") {
    return "No speech was detected. Check your microphone and try again, or type your answer.";
  }
  if (code === "network") {
    return "Speech recognition lost its network connection. Your saved answers are safe; retry or type your answer.";
  }
  if (code === "aborted") return "";
  return "Speech recognition stopped unexpectedly. Retry or type your answer instead.";
}

function stopTracks(stream) {
  stream?.getTracks().forEach((track) => track.stop());
}

export default function useSpeechRecognition() {
  const recognitionRef = useRef(null);
  const finalTranscriptRef = useRef("");
  const interimTranscriptRef = useRef("");
  const transcriptEditedRef = useRef(false);
  const isStartingRef = useRef(false);
  const cancelStartRef = useRef(false);
  const stopRequestedRef = useRef(false);
  const mountedRef = useRef(false);
  const [supported, setSupported] = useState(false);
  const [supportChecked, setSupportChecked] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscriptState] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [error, setError] = useState("");

  const updateTranscript = useCallback((value) => {
    transcriptEditedRef.current = true;
    finalTranscriptRef.current = value;
    setTranscriptState(value);
  }, []);

  const resetTranscript = useCallback(() => {
    finalTranscriptRef.current = "";
    interimTranscriptRef.current = "";
    transcriptEditedRef.current = false;
    setTranscriptState("");
    setInterimTranscript("");
    setError("");
  }, []);

  const clearError = useCallback(() => setError(""), []);

  const start = useCallback(async () => {
    if (isStartingRef.current || recognitionRef.current) return false;
    cancelStartRef.current = false;
    stopRequestedRef.current = false;
    isStartingRef.current = true;
    if (mountedRef.current) {
      setIsStarting(true);
      setError("");
    }

    let permissionStream;
    try {
      const Recognition =
        window.SpeechRecognition ?? window.webkitSpeechRecognition;
      if (!Recognition) {
        throw Object.assign(new Error("unsupported"), { name: "NotSupportedError" });
      }

      if (navigator.mediaDevices?.getUserMedia) {
        permissionStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stopTracks(permissionStream);
        permissionStream = undefined;
      }
      if (cancelStartRef.current) return false;

      const recognition = new Recognition();
      const startingTranscript = finalTranscriptRef.current;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = navigator.language || "en-US";
      recognitionRef.current = recognition;

      recognition.onstart = () => {
        if (mountedRef.current) setIsListening(true);
      };
      recognition.onresult = (event) => {
        transcriptEditedRef.current = false;
        const finalParts = [];
        const interimParts = [];
        for (let index = 0; index < event.results.length; index += 1) {
          const phrase = event.results[index][0]?.transcript?.trim();
          if (!phrase) continue;
          if (event.results[index].isFinal) finalParts.push(phrase);
          else interimParts.push(phrase);
        }
        finalTranscriptRef.current = [
          startingTranscript.trim(),
          finalParts.join(" "),
        ].filter(Boolean).join(" ");
        interimTranscriptRef.current = interimParts.join(" ");
        if (mountedRef.current) {
          setTranscriptState(finalTranscriptRef.current);
          setInterimTranscript(interimTranscriptRef.current);
        }
      };
      recognition.onerror = (event) => {
        if (event.error === "aborted" && stopRequestedRef.current) return;
        const message = recognitionErrorMessage(event.error);
        if (message && mountedRef.current) setError(message);
      };
      recognition.onend = () => {
        const trailingInterim = interimTranscriptRef.current.trim();
        if (trailingInterim && !transcriptEditedRef.current) {
          finalTranscriptRef.current = [
            finalTranscriptRef.current.trim(),
            trailingInterim,
          ].filter(Boolean).join(" ");
          if (mountedRef.current) setTranscriptState(finalTranscriptRef.current);
        }
        interimTranscriptRef.current = "";
        if (mountedRef.current) {
          setInterimTranscript("");
          setIsListening(false);
        }
        if (recognitionRef.current === recognition) recognitionRef.current = null;
        stopRequestedRef.current = false;
      };

      recognition.start();
      return true;
    } catch (error) {
      stopTracks(permissionStream);
      if (!cancelStartRef.current && mountedRef.current) {
        if (error.name === "NotSupportedError") {
          setError("Speech recognition is not supported in this browser. Type your answer in the transcript field.");
        } else if (error.name === "NotAllowedError" || error.name === "SecurityError") {
          setError("Microphone permission was denied. Allow microphone access in browser settings, or type your answer instead.");
        } else if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
          setError("No usable microphone was found. Connect a microphone or type your answer instead.");
        } else if (error.name === "NotReadableError" || error.name === "TrackStartError") {
          setError("The microphone could not be opened. Close other apps using it and retry, or type your answer.");
        } else {
          setError("Could not start speech recognition. Check microphone access and retry, or type your answer.");
        }
      }
      if (recognitionRef.current) recognitionRef.current = null;
      if (mountedRef.current) setIsListening(false);
      return false;
    } finally {
      isStartingRef.current = false;
      if (mountedRef.current) setIsStarting(false);
    }
  }, []);

  const stop = useCallback(() => {
    cancelStartRef.current = true;
    stopRequestedRef.current = true;
    const recognition = recognitionRef.current;
    if (!recognition) return;
    try {
      recognition.stop();
    } catch {
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      if (mountedRef.current) setIsListening(false);
    }
  }, []);

  const abort = useCallback(() => {
    cancelStartRef.current = true;
    stopRequestedRef.current = true;
    const recognition = recognitionRef.current;
    recognitionRef.current = null;
    if (recognition) {
      try {
        recognition.abort();
      } catch {
        if (mountedRef.current) setError("Speech recognition could not be stopped cleanly.");
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    setSupported(Boolean(window.SpeechRecognition ?? window.webkitSpeechRecognition));
    setSupportChecked(true);
    return () => {
      mountedRef.current = false;
      cancelStartRef.current = true;
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      if (recognition) {
        try {
          recognition.abort();
        } catch {
          // The browser may already have ended this recognition instance.
        }
      }
    };
  }, []);

  return {
    supported,
    supportChecked,
    isStarting,
    isListening,
    transcript,
    interimTranscript,
    error,
    start,
    stop,
    abort,
    updateTranscript,
    resetTranscript,
    clearError,
  };
}
