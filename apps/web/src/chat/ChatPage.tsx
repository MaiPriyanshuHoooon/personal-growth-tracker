import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import { ChatSend, type ChatMessage, type Conversation } from "@pgt/contracts";
import { Button } from "../components/Button";
import { GlassCard } from "../components/GlassCard";
import { ApiError, createConversation, getConversation, listConversations, streamChat, updateConversation } from "../lib/api";
import "./chat.css";

const GENERIC_FAILURE = "Something went wrong. Try again.";

const failureMessage = (failure: unknown) => {
  if (failure instanceof ApiError && failure.status === 429) return "Daily AI limit reached. Try again tomorrow.";
  if (failure instanceof ApiError && failure.status === 503) return "AI is not configured yet.";
  if (failure instanceof ApiError && failure.title) return failure.title;
  return GENERIC_FAILURE;
};

const isHttps = (href: string | undefined) => {
  if (!href) return false;
  try {
    return new URL(href).protocol === "https:";
  } catch {
    return false;
  }
};

const markdownComponents: Components = {
  a: ({ href, children }) =>
    isHttps(href) ? (
      <>
        <a href={href} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
        <span className="chat-host t-footnote"> {new URL(href as string).hostname}</span>
      </>
    ) : (
      <span>{children}</span>
    ),
  img: () => null,
  iframe: () => null,
  script: () => null,
};

const Markdown = ({ text }: { text: string }) => (
  <div className="chat-markdown">
    <ReactMarkdown rehypePlugins={[rehypeSanitize]} components={markdownComponents} disallowedElements={["img", "iframe", "script"]} unwrapDisallowed>
      {text}
    </ReactMarkdown>
  </div>
);

type Shown = Pick<ChatMessage, "id" | "role" | "text">;

const MessageRow = ({ message }: { message: Shown }) => (
  <li className="chat-message" data-role={message.role}>
    {message.role === "model" ? <Markdown text={message.text} /> : <p className="t-body chat-plain">{message.text}</p>}
  </li>
);

export const ChatPage = () => {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Shown[]>([]);
  const [streaming, setStreaming] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const counter = useRef(0);

  const active = conversations.find((conversation) => conversation.id === activeId) ?? null;

  useEffect(() => {
    let cancelled = false;
    listConversations()
      .then((list) => {
        if (cancelled) return;
        setConversations(list);
        setActiveId(list[0]?.id ?? null);
      })
      .catch(() => {
        if (!cancelled) setFailure(GENERIC_FAILURE);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    let cancelled = false;
    setStreaming("");
    getConversation(activeId)
      .then((thread) => {
        if (!cancelled) setMessages(thread.messages);
      })
      .catch(() => {
        if (!cancelled) setFailure(GENERIC_FAILURE);
      });
    return () => {
      cancelled = true;
    };
  }, [activeId]);

  const startConversation = async () => {
    setFailure("");
    try {
      const created = await createConversation();
      setConversations((list) => [created, ...list]);
      setActiveId(created.id);
    } catch (error) {
      setFailure(failureMessage(error));
    }
  };

  const toggleUseMyData = async () => {
    if (!active) return;
    setFailure("");
    try {
      const updated = await updateConversation(active.id, { useMyData: !active.useMyData });
      setConversations((list) => list.map((conversation) => (conversation.id === updated.id ? updated : conversation)));
    } catch (error) {
      setFailure(failureMessage(error));
    }
  };

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeId || busy) return;
    const parsed = ChatSend.safeParse({ text: draft });
    if (!parsed.success) return;
    const { text } = parsed.data;
    counter.current += 1;
    setFailure("");
    setBusy(true);
    setDraft("");
    setMessages((list) => [...list, { id: `local-user-${counter.current}`, role: "user", text }]);
    let reply = "";
    try {
      const done = await streamChat(activeId, text, (delta) => {
        reply += delta;
        setStreaming(reply);
      });
      setMessages((list) => [...list, { id: done.messageId, role: "model", text: reply }]);
    } catch (error) {
      setDraft(text);
      setFailure(failureMessage(error));
    } finally {
      setStreaming("");
      setBusy(false);
    }
  };

  const submitOnEnter = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  };

  return (
    <GlassCard className="stack-lg" label="Chat">
      <div className="card-head">
        <h2 className="t-headline">Chat</h2>
        <Button onClick={() => void startConversation()}>New chat</Button>
      </div>
      <div className="chat-layout">
        <ul aria-label="Conversations" className="chat-conversations">
          {conversations.map((conversation) => (
            <li key={conversation.id}>
              <button
                type="button"
                className="chat-conversation t-callout"
                aria-current={conversation.id === activeId ? "true" : undefined}
                disabled={busy}
                onClick={() => setActiveId(conversation.id)}
              >
                {conversation.title}
              </button>
            </li>
          ))}
        </ul>
        {active && (
          <div className="chat-main">
            <button
              type="button"
              role="switch"
              aria-checked={active.useMyData}
              className="chat-switch t-callout"
              onClick={() => void toggleUseMyData()}
            >
              <span className="chat-switch-track" aria-hidden="true">
                <span className="chat-switch-knob" />
              </span>
              Use my data
            </button>
            <ul aria-label="Conversation" aria-busy={busy} className="chat-thread">
              {messages.map((message) => (
                <MessageRow key={message.id} message={message} />
              ))}
              {streaming && <MessageRow message={{ id: "streaming", role: "model", text: streaming }} />}
            </ul>
            {failure && (
              <p role="alert" className="t-subhead chat-error">
                {failure}
              </p>
            )}
            <form className="chat-composer" onSubmit={(event) => void send(event)}>
              <label htmlFor="chat-message" className="sr-only">
                Message
              </label>
              <textarea
                id="chat-message"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={submitOnEnter}
                className="field-control chat-input"
                rows={2}
              />
              <Button type="submit" disabled={busy}>
                Send
              </Button>
            </form>
          </div>
        )}
      </div>
      {!active && failure && (
        <p role="alert" className="t-subhead chat-error">
          {failure}
        </p>
      )}
    </GlassCard>
  );
};
