import { useCallback, useEffect, useRef, useState } from "react";

function speechErrorMessage(errorCode) {
  if (errorCode === "not-allowed") {
    return "Question audio was blocked by the browser. Use Repeat question or continue with the text.";
  }
  if (errorCode === "voice-unavailable") {
    return "No speech voice is available in this browser. Continue with the displayed question.";
  }
  return "Question audio could not be played. Continue with the displayed question.";
}

export default function useSpeechSynthesis() {
  const utteranceRef = useRef(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState("");
  const supported =
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    "SpeechSynthesisUtterance" in window;

  const speak = useCallback((text) => {
    if (!supported) {
      setError("Text-to-speech is not supported in this browser. The question remains available to read.");
      return false;
    }
    if (!text?.trim()) return false;
    if (utteranceRef.current) return false;

    setError("");
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = navigator.language || "en-US";
    utterance.onstart = () => {
      if (utteranceRef.current === utterance) setIsSpeaking(true);
    };
    utterance.onend = () => {
      if (utteranceRef.current === utterance) {
        utteranceRef.current = null;
        setIsSpeaking(false);
      }
    };
    utterance.onerror = (event) => {
      if (utteranceRef.current !== utterance) return;
      utteranceRef.current = null;
      setIsSpeaking(false);
      if (event.error !== "canceled" && event.error !== "interrupted") {
        setError(speechErrorMessage(event.error));
      }
    };

    utteranceRef.current = utterance;
    setIsSpeaking(true);
    try {
      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      utteranceRef.current = null;
      setIsSpeaking(false);
      setError(speechErrorMessage("synthesis-failed"));
      return false;
    }
  }, [supported]);

  const stop = useCallback(() => {
    if (!utteranceRef.current) return;
    utteranceRef.current = null;
    window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, []);

  const clearError = useCallback(() => setError(""), []);

  useEffect(() => () => {
    if (utteranceRef.current) {
      utteranceRef.current = null;
      window.speechSynthesis.cancel();
    }
  }, []);

  return { supported, isSpeaking, error, speak, stop, clearError };
}
