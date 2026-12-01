import { useEffect, useRef, useState } from "react";
import {
  getCheckedRun,
  getOpenIncident,
  onCheckedRun,
} from "../assistantContext";
import { getLanguage, tr } from "../i18n";
import type { View } from "../router";
import { visitorToken } from "../visitor";

type Message = { role: "user" | "assistant"; content: string };

const fileSuggestions = [
  "Summarize my file",
  "Which lines should I fix first?",
];
const suggestions = [
  "What is this website?",
  "Explain the open problem simply",
  "How do I check my own file?",
  "What does this page do?",
];

/** Floating "Help me" chat available on every page. */
export function AssistantChat({ view }: { view: View }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const [hasFile, setHasFile] = useState(getCheckedRun() !== null);
  useEffect(() => {
    const unsubscribe = onCheckedRun(() =>
      setHasFile(getCheckedRun() !== null),
    );
    return () => {
      unsubscribe();
    };
  }, []);

  // Scroll only the message list (scrollIntoView would also shift the panel and the page).
  useEffect(() => {
    if (body.current) body.current.scrollTop = body.current.scrollHeight;
  }, [messages, busy, open]);

  const send = async (content: string) => {
    const question = content.trim();
    if (!question || busy) return;
    const next: Message[] = [...messages, { role: "user", content: question }];
    setMessages(next);
    setText("");
    setBusy(true);
    try {
      const response = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Visitor-Token": visitorToken(),
        },
        body: JSON.stringify({
          messages: next.slice(-12),
          page: view,
          language: getLanguage(),
          incident_id: getOpenIncident(),
          run_id: getCheckedRun(),
        }),
      });
      const body = (await response.json().catch(() => null)) as {
        reply?: string;
      } | null;
      const reply =
        response.status === 429
          ? tr(
              "You're sending messages too fast. Wait a few minutes and try again.",
            )
          : typeof body?.reply === "string"
            ? body.reply
            : tr("Something went wrong. Try again.");
      setMessages([...next, { role: "assistant", content: reply }]);
    } catch {
      setMessages([
        ...next,
        { role: "assistant", content: tr("Something went wrong. Try again.") },
      ]);
    } finally {
      setBusy(false);
    }
  };

  if (!open)
    return (
      <button
        className="assistant-fab"
        onClick={() => setOpen(true)}
        aria-label={tr("Help me")}
      >
        <span aria-hidden="true">💬</span> {tr("Help me")}
      </button>
    );

  return (
    <section
      className="assistant-panel"
      role="dialog"
      aria-label={tr("ProofLine helper")}
    >
      <header>
        <strong>{tr("ProofLine helper")}</strong>
        <button
          className="assistant-close"
          onClick={() => setOpen(false)}
          aria-label={tr("Close")}
        >
          ×
        </button>
      </header>
      <div className="assistant-body" ref={body}>
        {messages.length === 0 && (
          <>
            <p className="assistant-hello">
              {tr(
                "Hi! Ask me anything about this website or the problem you're looking at.",
              )}
            </p>
            <div className="assistant-chips">
              {[...(hasFile ? fileSuggestions : []), ...suggestions].map(
                (s) => (
                  <button key={s} onClick={() => void send(tr(s))}>
                    {tr(s)}
                  </button>
                ),
              )}
            </div>
          </>
        )}
        {messages.map((m, i) => (
          <p key={i} className={`assistant-msg from-${m.role}`}>
            {m.content}
          </p>
        ))}
        {busy && (
          <p className="assistant-msg from-assistant typing">
            {tr("Thinking…")}
          </p>
        )}
      </div>
      <form
        className="assistant-input"
        onSubmit={(event) => {
          event.preventDefault();
          void send(text);
        }}
      >
        <input
          value={text}
          maxLength={1000}
          onChange={(event) => setText(event.target.value)}
          placeholder={tr("Type your question…")}
          aria-label={tr("Your question")}
        />
        <button type="submit" disabled={busy || !text.trim()}>
          {tr("Send")}
        </button>
      </form>
      <small className="assistant-note">
        {tr("AI can make mistakes. Your chat is not saved.")}
      </small>
    </section>
  );
}
