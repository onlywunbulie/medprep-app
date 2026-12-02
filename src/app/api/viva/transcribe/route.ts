import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/session";
import { AiError } from "@/lib/ai/errors";
import { isSupportedAudioType, transcribe } from "@/lib/voice";

/** Audio is posted here rather than to a server action so it streams as multipart. */
export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 25 * 1024 * 1024;

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  // Refused before the body is read, so an oversized request costs nothing.
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (!declared || declared > MAX_BYTES + 64 * 1024) {
    return NextResponse.json({ error: "That file is too large." }, { status: 413 });
  }

  const form = await request.formData();
  const audio = form.get("audio");

  if (!(audio instanceof File)) {
    return NextResponse.json({ error: "No audio supplied" }, { status: 400 });
  }
  if (audio.size === 0) {
    return NextResponse.json({ error: "Recording was empty" }, { status: 400 });
  }
  if (audio.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "Recording is too long — keep answers under a few minutes." },
      { status: 413 },
    );
  }

  // The client converts to WAV before uploading. If something arrives in
  // another container, say so plainly rather than letting the model reject it
  // as a generic invalid argument.
  if (!isSupportedAudioType(audio.type)) {
    console.error(`[viva] unsupported audio container: ${audio.type}`);
    return NextResponse.json(
      {
        error:
          "That recording format is not supported on this browser. Type your answer instead.",
      },
      { status: 415 },
    );
  }

  try {
    const text = await transcribe(user.id, audio);
    if (!text) {
      return NextResponse.json(
        { error: "Nothing was audible in that recording." },
        { status: 422 },
      );
    }
    return NextResponse.json({ text });
  } catch (error) {
    // A budget refusal is a normal, explainable state, not a server fault —
    // and its message tells her exactly what happened.
    if (error instanceof AiError) {
      return NextResponse.json({ error: error.message }, { status: 429 });
    }

    console.error("[viva] transcription failed:", error);
    return NextResponse.json(
      { error: "Could not transcribe that — you can type your answer instead." },
      { status: 502 },
    );
  }
}
