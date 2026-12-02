"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

/**
 * The examiner's voice, spoken by the browser.
 *
 * Uses the Web Speech API rather than a server-side text-to-speech call. For
 * *output* the tradeoffs invert compared to input: synthesis is free, starts
 * instantly, needs no network round trip on a slow connection, and there is no
 * accent or terminology problem because the browser is reading text we wrote
 * rather than interpreting speech we received.
 *
 * (Transcription is the opposite case and stays server-side on Gemini — see
 * src/lib/voice/index.ts.)
 */

/** Prefers a natural-sounding English voice, falling back to whatever exists. */
function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;

  const english = voices.filter((v) => v.lang.startsWith("en"));
  const pool = english.length > 0 ? english : voices;

  // Nigerian English where available, then British, then anything English —
  // closer to the accent she will actually be examined in.
  return (
    pool.find((v) => v.lang === "en-NG") ??
    pool.find((v) => v.lang === "en-GB") ??
    pool[0]
  );
}

/**
 * Speech support is a browser fact, not React state, so it is read through
 * useSyncExternalStore rather than assigned in an effect. The server snapshot
 * reports unsupported so the button renders in its safe state until hydration.
 */
const noopSubscribe = () => () => {};

function isSpeechSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function useSpeech() {
  const [speaking, setSpeaking] = useState(false);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);

  const supported = useSyncExternalStore(
    noopSubscribe,
    isSpeechSupported,
    () => false,
  );

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

    // Voices load asynchronously in Chrome; the first call often returns [].
    const load = () => {
      voiceRef.current = pickVoice(window.speechSynthesis.getVoices());
    };
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);

    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", load);
      window.speechSynthesis.cancel();
    };
  }, []);

  const speak = useCallback((text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    if (voiceRef.current) utterance.voice = voiceRef.current;
    // Slightly slower than default: an examiner speaks deliberately, and it
    // gives her a moment to take the question in.
    utterance.rate = 0.95;
    utterance.pitch = 1;

    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);

    window.speechSynthesis.speak(utterance);
  }, []);

  const stop = useCallback(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  return { supported, speaking, speak, stop };
}
