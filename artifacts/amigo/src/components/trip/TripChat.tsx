import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { AlertTriangle, Loader2, Mic, Send, Sparkles, Square } from "lucide-react";
import { toast } from "sonner";
import { tripErrorMessage, tripErrorStatus, type ChatMessage } from "../../api/tripApi";
import { useSendTripMessage, useTranscribeVoice, type ProgressLine } from "../../hooks/use-trips";
import { formatRelativeTime } from "../../lib/tripFormat";

const MAX_MESSAGE_CHARS = 2000;
const MAX_RECORDING_MS = 90_000;
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

const SUGGESTIONS = [
  "Make it veg only",
  "Find a cheaper hotel closer to the venue",
  "Add one more day to explore",
  "Suggest a dinner place after the show",
];

const RECORDER_TYPES: { mime: string; ext: string }[] = [
  { mime: "audio/webm;codecs=opus", ext: "webm" },
  { mime: "audio/webm", ext: "webm" },
  { mime: "audio/mp4", ext: "m4a" },
  { mime: "audio/ogg;codecs=opus", ext: "ogg" },
];

function pickRecorderType(): { mime: string; ext: string } | null {
  if (typeof window === "undefined" || typeof window.MediaRecorder === "undefined") return null;
  return RECORDER_TYPES.find((type) => window.MediaRecorder.isTypeSupported(type.mime)) ?? { mime: "", ext: "webm" };
}

interface TripChatProps {
  tripId: string;
  messages: ChatMessage[];
  loading: boolean;
  viewerId: string | null;
  memberName: (userId: number | null | undefined) => string | null;
  working: boolean;
  progress: ProgressLine[];
  jobError: string | null;
  onClearJobError: () => void;
  onSent: (turnId: string) => void;
}

export function TripChat({
  tripId,
  messages,
  loading,
  viewerId,
  memberName,
  working,
  progress,
  jobError,
  onClearJobError,
  onSent,
}: TripChatProps) {
  const [text, setText] = useState("");
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const logRef = useRef<HTMLDivElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const stopTimerRef = useRef<number | null>(null);
  const tickRef = useRef<number | null>(null);
  const send = useSendTripMessage(tripId);
  const transcribe = useTranscribeVoice(tripId);
  // mediaDevices is missing on plain-http origins and in older browsers.
  const voiceSupported = Boolean(
    typeof navigator !== "undefined" &&
      typeof navigator.mediaDevices?.getUserMedia === "function" &&
      pickRecorderType(),
  );

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [messages.length, progress.length, working, jobError]);

  useEffect(
    () => () => {
      if (stopTimerRef.current) window.clearTimeout(stopTimerRef.current);
      if (tickRef.current) window.clearInterval(tickRef.current);
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.onstop = null;
        recorder.stop();
      }
    },
    [],
  );

  const trimmed = text.trim();
  const tooLong = trimmed.length > MAX_MESSAGE_CHARS;

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!trimmed || tooLong || send.isPending) return;
    onClearJobError();
    send.mutate(trimmed, {
      onSuccess: (response) => {
        setText("");
        onSent(response.turn_id);
        if (response.queued_behind > 0) {
          toast.message(`Queued: the planner will get to it after ${response.queued_behind} other request${response.queued_behind > 1 ? "s" : ""}.`);
        }
      },
      onError: (error) => toast.error(tripErrorMessage(error)),
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  const stopRecording = () => {
    if (stopTimerRef.current) window.clearTimeout(stopTimerRef.current);
    if (tickRef.current) window.clearInterval(tickRef.current);
    stopTimerRef.current = null;
    tickRef.current = null;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
    setRecording(false);
  };

  const startRecording = async () => {
    const type = pickRecorderType();
    if (!type || typeof navigator.mediaDevices?.getUserMedia !== "function") {
      toast.error("Voice notes aren't supported in this browser.");
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      toast.error("Allow microphone access to record a voice note.");
      return;
    }

    const recorder = type.mime ? new MediaRecorder(stream, { mimeType: type.mime }) : new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      recorderRef.current = null;
      const audio = new Blob(chunks, { type: recorder.mimeType || type.mime || "audio/webm" });
      if (audio.size === 0) return;
      if (audio.size > MAX_AUDIO_BYTES) {
        toast.error("That recording is over 10 MB. Try a shorter one.");
        return;
      }
      const ext = (recorder.mimeType || type.mime).includes("mp4") ? "m4a" : type.ext;
      transcribe.mutate(
        { audio, filename: `voice.${ext}` },
        {
          onSuccess: (result) => {
            const heard = result.text?.trim();
            if (!heard) {
              toast.error("We didn't catch any words. Try again a little closer to the mic.");
              return;
            }
            setText((current) => (current.trim() ? `${current.trim()} ${heard}` : heard));
            toast.message("Check the text, then press send.");
          },
          onError: (error) =>
            toast.error(
              tripErrorStatus(error) === 422
                ? "We didn't catch any words. Try again a little closer to the mic."
                : tripErrorMessage(error),
            ),
        },
      );
    };

    recorderRef.current = recorder;
    recorder.start();
    setSeconds(0);
    setRecording(true);
    tickRef.current = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    stopTimerRef.current = window.setTimeout(stopRecording, MAX_RECORDING_MS);
  };

  return (
    <section className="trip-chat" aria-label="Chat with the trip planner">
      <header className="trip-chat-head">
        <span className="trip-planner-mark" aria-hidden="true">
          <Sparkles size={15} />
        </span>
        <div>
          <strong>Trip planner</strong>
          <span>{working ? "Working on your trip…" : "Ask for changes in any language"}</span>
        </div>
      </header>

      <div className="trip-chat-log" ref={logRef} aria-live="polite">
        {loading && messages.length === 0 ? (
          <p className="trip-chat-empty">Loading the conversation…</p>
        ) : messages.length === 0 && !working ? (
          <p className="trip-chat-empty">
            Tell the planner what to change: food, budget, the hotel, extra days. It edits the plan for you.
          </p>
        ) : null}

        {messages.map((message) => {
          const mine = message.role === "user" && viewerId !== null && String(message.sender_id) === viewerId;
          const fromPlanner = message.role !== "user";
          const sender = fromPlanner ? "Planner" : mine ? "You" : memberName(message.sender_id) ?? "Member";
          return (
            <div
              key={message.seq}
              className={`trip-bubble ${fromPlanner ? "planner" : mine ? "mine" : "member"}`}
            >
              <span className="trip-bubble-meta">
                {sender}
                {message.created_at && <time dateTime={message.created_at}> · {formatRelativeTime(message.created_at)}</time>}
              </span>
              <p>{message.content}</p>
            </div>
          );
        })}

        {working && (
          <div className="trip-progress" role="status">
            <Loader2 size={14} className="animate-spin" aria-hidden="true" />
            <div>
              {progress.length === 0 ? (
                <span>The planner is working on it…</span>
              ) : (
                progress.map((line, index) => (
                  <span key={line.key} className={index === progress.length - 1 ? "current" : ""}>
                    {line.text}
                  </span>
                ))
              )}
            </div>
          </div>
        )}

        {jobError && (
          <div className="trip-chat-error" role="alert">
            <AlertTriangle size={14} aria-hidden="true" /> {jobError}
          </div>
        )}
      </div>

      {messages.length === 0 && !working && (
        <div className="trip-suggestions">
          {SUGGESTIONS.map((suggestion) => (
            <button key={suggestion} type="button" className="filter-chip" onClick={() => setText(suggestion)}>
              {suggestion}
            </button>
          ))}
        </div>
      )}

      <form className="trip-chat-form" onSubmit={submit}>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          rows={2}
          placeholder={recording ? "Listening…" : "e.g. Mujhe sirf veg khana chahiye"}
          aria-label="Message the trip planner"
          disabled={recording}
        />
        <div className="trip-chat-buttons">
          {voiceSupported && (
            <button
              type="button"
              className={`trip-icon-button${recording ? " recording" : ""}`}
              onClick={recording ? stopRecording : () => void startRecording()}
              disabled={transcribe.isPending || send.isPending}
              aria-label={recording ? "Stop recording" : "Record a voice note"}
              title={recording ? "Stop recording" : "Record a voice note"}
            >
              {transcribe.isPending ? (
                <Loader2 size={16} className="animate-spin" />
              ) : recording ? (
                <Square size={14} />
              ) : (
                <Mic size={16} />
              )}
            </button>
          )}
          <button
            type="submit"
            className="trip-icon-button send"
            disabled={!trimmed || tooLong || send.isPending || recording}
            aria-label="Send"
            title="Send"
          >
            {send.isPending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          </button>
        </div>
      </form>
      <p className="trip-chat-hint">
        {recording
          ? `Recording ${seconds}s · tap stop when you're done`
          : transcribe.isPending
            ? "Turning your voice note into text…"
            : tooLong
              ? `${trimmed.length}/${MAX_MESSAGE_CHARS} characters: shorten it a little`
              : "Enter to send · Shift+Enter for a new line"}
      </p>
    </section>
  );
}
