// The bottom of every chat. Voice first on touch screens: tap the wide bar to
// start recording and tap again to send (the bubble beside it cancels). Holding
// works too: hold while you talk and let go to send (slide up to cancel). A
// small keyboard bubble on the right switches to typing. With a mouse
// and keyboard it starts in typing mode, and the mic bubble switches to voice.
// Phone twin: mobile/src/ui/ChatComposer.tsx.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { DICTATION_MAX_SECONDS, NO_DICTATION_PROVIDER, pickDictationProvider } from "../../shared/speech";
import type { Provider } from "../../shared/types";
import { api } from "../api";
import { DictationError, startRecording, type Recording } from "../dictation";
import { CloseIcon, KeyboardIcon, MicIcon } from "./Icons";

type Phase = "idle" | "starting" | "recording" | "transcribing";
type Note = { text: string; error: boolean } | null;

const CANCEL_DISTANCE = 70;
const MIN_MS = 500;
/** A press shorter than this is a tap: recording keeps going until the next tap. */
const TAP_MS = 350;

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
  // Tap mode: recording runs on after a short press, and the next press ends it.
  const [latched, setLatchedState] = useState(false);
  const latchedRef = useRef(false);
  const pressStart = useRef(0);
  const stopTap = useRef(false);
  const setLatched = (next: boolean) => {
    latchedRef.current = next;
    if (alive.current) setLatchedState(next);
  };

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
      setNote({ text: "Too short to send. Tap, talk, then tap again to send.", error: false });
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

  // Tap mode ends whenever recording does (sent, cancelled, failed or at the length limit).
  useEffect(() => {
    if (!isRecording && latchedRef.current) setLatched(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRecording]);

  const onPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    if (disabled) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (latchedRef.current) {
      stopTap.current = true;
      return;
    }
    pressStart.current = Date.now();
    pointerY.current = event.clientY;
    cancelRef.current = false;
    setCancelling(false);
    void start();
  };

  const onPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!isRecording || latchedRef.current) return;
    const away = pointerY.current - event.clientY > CANCEL_DISTANCE;
    if (away !== cancelRef.current) {
      cancelRef.current = away;
      setCancelling(away);
    }
  };

  const onPointerUp = () => {
    if (disabled) return;
    if (stopTap.current) {
      stopTap.current = false;
      setLatched(false);
      release();
    } else if (!cancelRef.current && Date.now() - pressStart.current < TAP_MS && phaseRef.current !== "idle") {
      setLatched(true);
    } else {
      release();
    }
  };

  // Enter or Space on the focused bar: start, then send.
  const onBarClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (event.detail !== 0 || disabled) return;
    if (latchedRef.current) {
      setLatched(false);
      release();
    } else {
      void start();
      if (phaseRef.current !== "idle") setLatched(true);
    }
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
  // While teammates work, talking or typing steers them; the square button stops them.
  let barLabel = busy ? "Tap to talk and steer" : "Tap to talk";
  if (disabled) barLabel = placeholder;
  else if (phase === "transcribing") barLabel = "Sending…";
  else if (cancelling) barLabel = "Let go to cancel";
  else if (latched) barLabel = `Tap to send ${time}`;
  else if (isRecording) barLabel = `Let go to send ${time}`;

  const stopButton = busy ? (
    <button type="button" className="stop-btn" onClick={onStop} aria-label="Stop" title="Stop">
      <span aria-hidden="true" />
    </button>
  ) : null;

  const shownNote: Note =
    isRecording && !cancelling
      ? {
          text: latched ? "Listening… tap again to send" : "Listening… slide up to cancel",
          error: false,
        }
      : note;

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
            className={`talk-bar pxb${isRecording ? " is-recording" : ""}${cancelling ? " is-cancel" : ""}`}
            disabled={disabled || phase === "transcribing"}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => {
              stopTap.current = false;
              if (latchedRef.current) return;
              cancelRef.current = true;
              release();
            }}
            onClick={onBarClick}
            onContextMenu={(event) => event.preventDefault()}
            aria-label={latched ? "Tap to send" : "Tap to talk, or hold while you talk"}
          >
            <MicIcon size={18} />
            <span>{barLabel}</span>
          </button>
          {stopButton}
          {latched ? (
            <button
              type="button"
              className="mode-bubble"
              onClick={() => {
                setLatched(false);
                cancel();
              }}
              aria-label="Cancel recording"
              title="Cancel recording"
            >
              <CloseIcon size={20} />
            </button>
          ) : (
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
          )}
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
          <button type="submit" className="send-btn pxb" disabled={draft.trim() === "" || disabled}>
            {busy ? "Steer" : "Send"}
          </button>
          {stopButton}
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
