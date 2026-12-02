"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { toWav } from "./wav";

/**
 * Microphone recording for the viva.
 *
 * Container format is negotiated rather than assumed: Chrome and Firefox give
 * WebM/Opus, Safari gives MP4/AAC, and hardcoding either produces an empty
 * recording on the other. The transcription API accepts both.
 */

const PREFERRED_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return PREFERRED_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
}

/**
 * Microphone support is a browser fact, not React state, so it is read through
 * useSyncExternalStore rather than assigned in an effect. The server snapshot
 * assumes support so the markup matches the common case; React reconciles on
 * the client if the browser turns out to lack it.
 */
const noopSubscribe = () => () => {};

function isRecordingSupported(): boolean {
  return (
    typeof MediaRecorder !== "undefined" &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export type RecorderState = "idle" | "recording" | "stopping";

export function useRecorder() {
  const [state, setState] = useState<RecorderState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);

  const supported = useSyncExternalStore(
    noopSubscribe,
    isRecordingSupported,
    () => true,
  );

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  // Release the microphone if the component unmounts mid-recording, or the
  // browser keeps showing the recording indicator after she navigates away.
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  // The counter is reset in start(), not here — resetting inside the effect
  // would be a synchronous setState during an effect and cascade a render.
  useEffect(() => {
    if (state !== "recording") return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [state]);

  const start = useCallback(async () => {
    setError(null);
    setSeconds(0);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const mimeType = pickMimeType();
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType } : undefined,
      );

      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorderRef.current = recorder;
      recorder.start();
      setState("recording");
    } catch (cause) {
      const message =
        cause instanceof DOMException && cause.name === "NotAllowedError"
          ? "Microphone access was blocked. You can type your answer instead."
          : "Could not start recording. You can type your answer instead.";
      setError(message);
      setState("idle");
    }
  }, []);

  /**
   * Stops recording and resolves with the audio as WAV, or null if nothing was
   * captured.
   *
   * The conversion happens here rather than at the call site so every consumer
   * gets a format the transcriber accepts — WebM, which is what Chrome records,
   * is rejected outright.
   */
  const stop = useCallback(async (): Promise<File | null> => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") return null;

    setState("stopping");

    const blob = await new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        resolve(
          new Blob(chunksRef.current, {
            type: recorder.mimeType || "audio/webm",
          }),
        );
      };
      recorder.stop();
    });

    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
    setState("idle");

    if (blob.size === 0) return null;

    try {
      const wav = await toWav(blob);
      return new File([wav], "answer.wav", { type: "audio/wav" });
    } catch (cause) {
      console.error("Could not convert the recording to WAV:", cause);
      setError(
        "Could not process that recording. You can type your answer instead.",
      );
      return null;
    }
  }, []);

  const cancel = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = null;
      recorder.stop();
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
    chunksRef.current = [];
    setState("idle");
  }, []);

  return { state, error, supported, seconds, start, stop, cancel };
}
