import { useEffect, useRef, useState } from "react";
import { DICTATION_MAX_SECONDS, NO_DICTATION_PROVIDER, pickDictationProvider } from "../../shared/speech";
import type { Provider } from "../../shared/types";
import { api } from "../api";
import { DictationError, startRecording, type Recording } from "../dictation";
import { MicIcon, StopIcon } from "./Icons";

type Phase = "idle" | "starting" | "recording" | "transcribing";

/**
 * The microphone in the chat composer. Tap to start, tap again to stop; the
 * words are handed to `onText`. Reports what it is doing through `onNote`
 * (null clears it) so the composer can show one line above the input.
 */
export function DictationButton({
  providers,
  disabled,
  onText,
  onNote,
}: {
  providers: Provider[];
  disabled?: boolean;
  onText: (text: string) => void;
  onNote: (note: { text: string; error: boolean } | null) => void;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const recording = useRef<Recording | null>(null);
  const alive = useRef(true);
  const picked = pickDictationProvider(providers);

  // Let go of the microphone if the chat closes mid-recording.
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      recording.current?.cancel();
      recording.current = null;
    };
  }, []);

  const finish = async () => {
    const current = recording.current;
    if (!current) return;
    recording.current = null;
    setPhase("transcribing");
    onNote({ text: "Turning your words into text…", error: false });
    try {
      const audio = await current.stop();
      const text = await api.transcribe(audio);
      if (!alive.current) return;
      if (text) {
        onText(text);
        onNote(null);
      } else {
        onNote({ text: "No words came through. Try again, a little closer to the microphone.", error: true });
      }
    } catch (err) {
      if (alive.current) onNote({ text: err instanceof Error ? err.message : "Dictation failed.", error: true });
    } finally {
      if (alive.current) setPhase("idle");
    }
  };

  // Count the seconds, and stop before the speech API's length limit.
  useEffect(() => {
    if (phase !== "recording") return;
    const started = Date.now();
    setSeconds(0);
    const timer = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - started) / 1000);
      setSeconds(elapsed);
      if (elapsed >= DICTATION_MAX_SECONDS) void finish();
    }, 250);
    return () => window.clearInterval(timer);
    // finish only reads refs and stable setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const start = async () => {
    if (!picked) {
      onNote({ text: NO_DICTATION_PROVIDER, error: true });
      return;
    }
    setPhase("starting");
    onNote(null);
    try {
      const started = await startRecording();
      if (!alive.current) {
        started.cancel();
        return;
      }
      recording.current = started;
      setPhase("recording");
      onNote({ text: "Listening… tap the button again when you're done.", error: false });
    } catch (err) {
      setPhase("idle");
      onNote({ text: err instanceof DictationError ? err.message : "Could not start recording.", error: true });
    }
  };

  const onClick = () => {
    if (phase === "idle") void start();
    else if (phase === "recording") void finish();
  };

  const label =
    phase === "recording" ? "Stop dictation" : phase === "transcribing" ? "Transcribing" : "Dictate a message";
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <button
      type="button"
      className={`mic-btn${phase === "recording" ? " is-recording" : ""}${phase === "transcribing" || phase === "starting" ? " is-working" : ""}`}
      onClick={onClick}
      disabled={(disabled && phase === "idle") || phase === "starting" || phase === "transcribing"}
      aria-label={label}
      aria-pressed={phase === "recording"}
      title={picked ? `${label} (${picked.provider.name})` : label}
    >
      {phase === "recording" ? <StopIcon size={18} /> : <MicIcon size={20} />}
      {phase === "recording" && <span className="mic-time">{time}</span>}
    </button>
  );
}
