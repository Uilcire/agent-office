// Recording for dictation. Speech-to-text APIs such as DeepSeek's accept
// 16-bit PCM WAV, which browsers do not record on their own (MediaRecorder
// gives WebM or MP4), so this taps the microphone with Web Audio, keeps the
// samples, and writes a 16 kHz mono WAV file when recording stops.

const TARGET_RATE = 16_000;

// Runs on the audio thread and posts each block of samples back.
const WORKLET = `
class Tap extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) this.port.postMessage(channel.slice(0));
    return true;
  }
}
registerProcessor("dictation-tap", Tap);
`;

export interface Recording {
  /** Stop and get the WAV file. */
  stop: () => Promise<Blob>;
  /** Stop and throw the audio away. */
  cancel: () => void;
}

export class DictationError extends Error {}

/** Mix down to 16 kHz by averaging, which is plenty for speech. */
function downsample(samples: Float32Array, fromRate: number): Float32Array {
  if (fromRate === TARGET_RATE) return samples;
  const ratio = fromRate / TARGET_RATE;
  const out = new Float32Array(Math.floor(samples.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(samples.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += samples[j];
    out[i] = end > start ? sum / (end - start) : 0;
  }
  return out;
}

function encodeWav(samples: Float32Array, rate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  ascii(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true); // size of the fmt chunk
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true); // bytes per second
  view.setUint16(32, 2, true); // bytes per sample frame
  view.setUint16(34, 16, true); // bits per sample
  ascii(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

/** Ask for the microphone and start recording. */
export async function startRecording(): Promise<Recording> {
  if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === "undefined") {
    throw new DictationError("This browser cannot record audio. Try a recent Chrome, Safari or Firefox.");
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
  } catch (err) {
    const name = err instanceof DOMException ? err.name : "";
    throw new DictationError(
      name === "NotAllowedError" || name === "SecurityError"
        ? "The browser blocked the microphone. Allow it for this site, then try again."
        : "Could not open the microphone.",
    );
  }

  const context = new AudioContext();
  const chunks: Float32Array[] = [];
  let finished = false;

  const release = () => {
    finished = true;
    stream.getTracks().forEach((track) => track.stop());
    void context.close();
  };

  try {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
    try {
      await context.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    const source = context.createMediaStreamSource(stream);
    const tap = new AudioWorkletNode(context, "dictation-tap");
    tap.port.onmessage = (event: MessageEvent<Float32Array>) => {
      if (!finished) chunks.push(event.data);
    };
    source.connect(tap);
    // Some browsers only run a node that leads to the speakers. It outputs silence.
    tap.connect(context.destination);
    if (context.state === "suspended") await context.resume();
  } catch {
    release();
    throw new DictationError("Could not start recording.");
  }

  return {
    stop: async () => {
      const rate = context.sampleRate;
      release();
      const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
      const joined = new Float32Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        joined.set(chunk, offset);
        offset += chunk.length;
      }
      return encodeWav(downsample(joined, rate), TARGET_RATE);
    },
    cancel: release,
  };
}
