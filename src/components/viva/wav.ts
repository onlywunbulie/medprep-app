"use client";

/**
 * Converts recorded audio to 16 kHz mono WAV.
 *
 * MediaRecorder gives WebM/Opus in Chrome and MP4/AAC in Safari, and Gemini
 * rejects WebM outright (`INVALID_ARGUMENT`). Rather than transcoding on the
 * server — which would mean shipping ffmpeg into a serverless function — the
 * browser decodes and re-encodes locally using the Web Audio API it already
 * has.
 *
 * 16 kHz mono is deliberate. It is the standard sample rate for speech
 * recognition, discards nothing a transcriber uses, and keeps the upload small
 * on a slow connection: roughly 32 KB per second, so a minute-long answer is
 * about 2 MB rather than the ~10 MB a 48 kHz stereo WAV would be.
 */

const TARGET_SAMPLE_RATE = 16_000;

export async function toWav(blob: Blob): Promise<Blob> {
  const AudioContextCtor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioContextCtor) {
    throw new Error("This browser cannot process audio.");
  }

  const bytes = await blob.arrayBuffer();

  const decodeContext = new AudioContextCtor();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeContext.decodeAudioData(bytes);
  } finally {
    // Each context holds a hardware handle; browsers cap how many can exist.
    void decodeContext.close();
  }

  // Rendering into a mono context at the target rate does the downmix and the
  // resample in one pass, using the browser's own resampler.
  const frameCount = Math.ceil(
    (decoded.duration * TARGET_SAMPLE_RATE) || 1,
  );
  const offline = new OfflineAudioContext(1, frameCount, TARGET_SAMPLE_RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();

  const rendered = await offline.startRendering();

  return encodeWav(rendered.getChannelData(0), TARGET_SAMPLE_RATE);
}

/** Wraps float samples as 16-bit PCM in a WAV container. */
function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const bytesPerSample = 2;
  const buffer = new ArrayBuffer(44 + samples.length * bytesPerSample);
  const view = new DataView(buffer);

  const writeText = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  const dataBytes = samples.length * bytesPerSample;

  writeText(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeText(8, "WAVE");

  writeText(12, "fmt ");
  view.setUint32(16, 16, true); // PCM header size
  view.setUint16(20, 1, true); // format: PCM
  view.setUint16(22, 1, true); // channels: mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true); // byte rate
  view.setUint16(32, bytesPerSample, true); // block align
  view.setUint16(34, 8 * bytesPerSample, true); // bits per sample

  writeText(36, "data");
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (const sample of samples) {
    // Clamp before scaling: values slightly outside [-1, 1] are legal in Web
    // Audio and would wrap around to the opposite sign as 16-bit integers.
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(offset, clamped * 0x7fff, true);
    offset += bytesPerSample;
  }

  return new Blob([buffer], { type: "audio/wav" });
}
