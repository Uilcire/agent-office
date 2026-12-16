// The bottom of every chat. Voice first on touch screens, WeChat style: a wide
// "Hold to talk" bar sends what you say when you let go (slide up to cancel),
// and a small keyboard bubble on the right switches to typing. With a mouse
// and keyboard it starts in typing mode, and the mic bubble switches to voice.
// Phone twin: mobile/src/ui/ChatComposer.tsx.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { DICTATION_MAX_SECONDS, NO_DICTATION_PROVIDER, pickDictationProvider } from "../../shared/speech";
import type { Provider } from "../../shared/types";
import { api } from "../api";
import { DictationError, startRecording, type Recording } from "../dictation";
import { KeyboardIcon, MicIcon, StopIcon } from "./Icons";

type Phase = "idle" | "starting" | "recording" | "transcribing";
type Note = { text: string; error: boolean } | null;

const CANCEL_DISTANCE = 70;
const MIN_MS = 500;

function touchScreen(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
}

export function ChatComposer({
  draft,
  onChangeDraft,
  onSubmit,
  busy,
  onStop,
  disabled = false,
  placeholder,
  providers,
  inputRef,
}: {
  draft: string;
  onChangeDraft: (text: string) => void;
  /** Send a message. The parent clears the draft, and puts it back if sending fails. */
  onSubmit: (text: string) => void;
  busy: boolean;
  onStop: () => void;
  disabled?: boolean;
  placeholder: string;
  providers: Provider[];
  inputRef?: RefObject<HTMLTextAreaElement | null>;
}) {
  const [mode, setMode] = useState<"voice" | "keyboard">(() => (touchScreen() ? "voice" : "keyboard"));
  const [phase, setPhaseState] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [note, setNote] = useState<Note>(null);
  const [cancelling, setCancelling] = useState(false);
  const ownInput = useRef<HTMLTextAreaElement>(null);
  const input = inputRef ?? ownInput;
  const phaseRef = useRef<Phase>("idle");
  const recording = useRef<Recording | null>(null);
  const startedAt = useRef(0);
  const pendingEnd = useRef<null | "send" | "cancel">(null);
  const pointerY = useRef(0);
  const cancelRef = useRef(false);
  const alive = useRef(true);

  const setPhase = (next: Phase) => {
    phaseRef.current = next;
    if (alive.current) setPhaseState(next);
  };

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      recording.current?.cancel();
      recording.current = null;
    };
  }, []);

  // Text in the box (an @mention, or a message that failed to send) belongs in keyboard mode.
  useEffect(() => {
    if (draft !== "" && mode === "voice") setMode("keyboard");
  }, [draft, mode]);

  // Grow the input with its text, up to a limit.
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "auto";
    // scrollHeight leaves out the borders, which the box height includes.
    const borders = el.offsetHeight - el.clientHeight;
    el.style.height = `${Math.min(el.scrollHeight + borders, 168)}px`;
  }, [draft, mode, input]);

  const cancel = () => {
    if (phaseRef.current === "starting") {
      pendingEnd.current = "cancel";
      return;
    }
    recording.current?.cancel();
    recording.current = null;
    setPhase("idle");
    setNote(null);
  };

  const finish = async () => {
    if (phaseRef.current === "starting") {
      pendingEnd.current = "send";
      return;
    }
    const current = recording.current;
    if (!current || phaseRef.current !== "recording") return;
    recording.current = null;
    if (Date.now() - startedAt.current < MIN_MS) {
      current.cancel();
      setPhase("idle");
      setNote({ text: "Hold the button while you talk, then let go to send.", error: false });
      return;
    }
    setPhase("transcribing");
    setNote({ text: "Turning your words into text…", error: false });
    try {
      const text = await api.transcribe(await current.stop());
      if (!alive.current) return;
      if (text) {
        setNote(null);
        onSubmit(text);
      } else {
        setNote({ text: "No words came through. Try again, a little closer to the microphone.", error: true });
      }
    } catch (err) {
      if (alive.current) setNote({ text: err instanceof Error ? err.message : "Voice input failed.", error: true });
    } finally {
      setPhase("idle");
    }
  };

  const start = async () => {
    if (phaseRef.current !== "idle") return;
    if (!pickDictationProvider(providers)) {
      setNote({ text: NO_DICTATION_PROVIDER, error: true });
      return;
    }
    pendingEnd.current = null;
    setPhase("starting");
    setNote(null);
    try {
      const started = await startRecording();
      if (!alive.current) {
        started.cancel();
        return;
      }
      recording.current = started;
      startedAt.current = Date.now();
      setPhase("recording");
      const pending = pendingEnd.current;
      pendingEnd.current = null;
      if (pending === "cancel") cancel();
      else if (pending === "send") void finish();
    } catch (err) {
      setPhase("idle");
      setNote({ text: err instanceof DictationError ? err.message : "Could not start recording.", error: true });
    }
  };

  const release = () => {
    if (cancelRef.current) {
      cancelRef.current = false;
      setCancelling(false);
      cancel();
    } else {
      void finish();
    }
  };

  // Count the seconds, and stop before the speech API's length limit.
  useEffect(() => {
    if (phase !== "recording") return;
    setSeconds(0);
    const timer = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt.current) / 1000);
      setSeconds(elapsed);
      if (elapsed >= DICTATION_MAX_SECONDS) release();
    }, 250);
    return () => window.clearInterval(timer);
    // release reads refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const isRecording = phase === "recording" || phase === "starting";

  const onPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    if (busy) {
      onStop();
      return;
    }
    if (disabled) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerY.current = event.clientY;
    cancelRef.current = false;
    setCancelling(false);
    void start();
  };

  const onPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!isRecording) return;
    const away = pointerY.current - event.clientY > CANCEL_DISTANCE;
    if (away !== cancelRef.current) {
      cancelRef.current = away;
      setCancelling(away);
    }
  };

  const onPointerUp = () => {
    if (busy || disabled) return;
    release();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends with a physical keyboard. On touch screens Enter adds a new
    // line, because the on-screen keyboard has no Shift+Enter.
    if (event.key === "Enter" && !event.shiftKey && !touchScreen() && !event.nativeEvent.isComposing) {
      event.preventDefault();
      onSubmit(draft);
    }
  };

  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  let barLabel = "Hold to talk";
  if (busy) barLabel = "Replying… tap to stop";
  else if (disabled) barLabel = placeholder;
  else if (phase === "transcribing") barLabel = "Sending…";
  else if (cancelling) barLabel = "Let go to cancel";
  else if (isRecording) barLabel = `Let go to send ${time}`;

  const shownNote: Note = isRecording && !cancelling ? { text: "Listening… slide up to cancel", error: false } : note;

  return (
    <>
      {shownNote && (
        <p className={`composer-note${shownNote.error ? " is-error" : ""}`} role={shownNote.error ? "alert" : "status"}>
          {shownNote.text}
        </p>
      )}
      {mode === "voice" ? (
        <div className="composer is-voice">
          <button
            type="button"
            className={`talk-bar pxb${isRecording ? " is-recording" : ""}${cancelling ? " is-cancel" : ""}${busy ? " is-busy" : ""}`}
            disabled={(disabled && !busy) || phase === "transcribing"}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
              cancelRef.current = true;
              release();
            }}
            onContextMenu={(event) => event.preventDefault()}
            aria-label={busy ? "Stop the replies" : "Hold to talk"}
          >
            {busy ? <StopIcon size={16} /> : <MicIcon size={18} />}
            <span>{barLabel}</span>
          </button>
          <button
            type="button"
            className="mode-bubble"
            disabled={isRecording}
            onClick={() => {
              setNote(null);
              setMode("keyboard");
              window.setTimeout(() => input.current?.focus(), 0);
            }}
            aria-label="Type instead"
            title="Type instead"
          >
            <KeyboardIcon size={20} />
          </button>
        </div>
      ) : (
        <form
          className="composer"
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit(draft);
          }}
        >
          <textarea
            className="px"
            ref={input}
            rows={1}
            value={draft}
            placeholder={placeholder}
            aria-label={placeholder}
            disabled={disabled}
            onChange={(event) => onChangeDraft(event.target.value)}
            onKeyDown={onKeyDown}
          />
          {busy ? (
            <button type="button" className="send-btn pxb is-stop" onClick={onStop} aria-label="Stop the replies">
              <StopIcon size={16} />
              <span>Stop</span>
            </button>
          ) : (
            <button type="submit" className="send-btn pxb" disabled={draft.trim() === "" || disabled}>
              Send
            </button>
          )}
          <button
            type="button"
            className="mode-bubble"
            disabled={draft.trim() !== ""}
            onClick={() => {
              setNote(null);
              setMode("voice");
            }}
            aria-label="Talk instead"
            title={draft.trim() !== "" ? "Send or clear the text to talk" : "Talk instead"}
          >
            <MicIcon size={20} />
          </button>
        </form>
      )}
    </>
  );
}
