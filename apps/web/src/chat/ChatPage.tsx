import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowUp } from "lucide-react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeSanitize from "rehype-sanitize";
import { ChatSend, type ChatMessage, type Conversation, type Proposal } from "@pgt/contracts";
import { ApiError, approveProposal, createConversation, getConversation, notifyTasksChanged, rejectProposal, streamChat, updateConversation } from "../lib/api";
import { ProposalView, isShownProposal } from "../components/ProposalView";
import { ThinkingRow } from "./ThinkingRow";
import { SkeletonCard } from "../components/SkeletonCard";
import { notifyConversationsChanged } from "./conversationsChanged";
import { ErrorPlayground } from "../game/ErrorPlayground";
import "../interview/practice.css";
import "./chat.css";

const GENERIC_FAILURE = "Something went wrong. Try again.";
const UNREACHABLE = "Couldn't reach the assistant. Try again in a moment.";
const HTTP_PHRASES = new Set(["", "Internal Server Error", "Bad Gateway", "Service Unavailable", "Gateway Timeout"]);
const STALE_PROPOSAL = "That change no longer fits. Ask the assistant again.";

const mergeProposals = (current: Proposal[], incoming: Proposal[]) => {
  const byId = new Map(incoming.map((proposal) => [proposal.id, proposal]));
  const kept = current.map((proposal) => byId.get(proposal.id) ?? proposal);
  const known = new Set(current.map((proposal) => proposal.id));
  return [...kept, ...incoming.filter((proposal) => !known.has(proposal.id))];
};

const failureMessage = (failure: unknown) => {
  if (failure instanceof ApiError && failure.status === 429) return "Daily AI limit reached. Try again tomorrow.";
  if (failure instanceof ApiError && failure.status === 503) return "AI is not configured yet.";
  if (failure instanceof ApiError && failure.status >= 500 && HTTP_PHRASES.has(failure.title)) return UNREACHABLE;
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
  <li className="practice-message chat-message t-body" data-role={message.role}>
    {message.role === "model" ? <Markdown text={message.text} /> : message.text}
  </li>
);

const TITLE_MAX = 60;

const titleFrom = (text: string) => {
  const line = text.replace(/\s+/g, " ").trim();
  if (line.length <= TITLE_MAX) return line;
  const cut = line.slice(0, TITLE_MAX - 4);
  return `${cut.slice(0, cut.lastIndexOf(" ") > 0 ? cut.lastIndexOf(" ") : cut.length)}…`;
};

const OPEN_DELAY_MS = 900;

type Props = { conversationId: string | null; onConversation: (id: string) => void; onApplied?: (proposal: Proposal) => void };

export const ChatPage = ({ conversationId, onConversation, onApplied }: Props) => {
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Shown[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [deciding, setDeciding] = useState<{ id: string; phase: "applying" | "opening" } | null>(null);
  const [streaming, setStreaming] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [loadingThread, setLoadingThread] = useState(false);
  const counter = useRef(0);
  const adopted = useRef<string | null>(null);
  const threadEnd = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLFormElement>(null);
  const [stage, setStage] = useState<HTMLDivElement | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!conversationId) {
      adopted.current = null;
      setConversation(null);
      setMessages([]);
      setProposals([]);
      setStreaming("");
      setFailure("");
      return;
    }
    if (adopted.current === conversationId) return;
    let cancelled = false;
    setStreaming("");
    setFailure("");
    setLoadingThread(true);
    getConversation(conversationId)
      .then((thread) => {
        if (cancelled) return;
        setConversation(thread.conversation);
        setMessages(thread.messages);
        setProposals(thread.proposals);
      })
      .catch(() => {
        if (!cancelled) setFailure(GENERIC_FAILURE);
      })
      .finally(() => {
        if (!cancelled) setLoadingThread(false);
      });
    return () => {
      cancelled = true;
      setLoadingThread(false);
    };
  }, [conversationId]);

  useEffect(() => {
    threadEnd.current?.scrollIntoView?.({ block: "end" });
  }, [messages, streaming, proposals, failure]);

  const toggleUseMyData = async () => {
    if (!conversation) return;
    setFailure("");
    try {
      setConversation(await updateConversation(conversation.id, { useMyData: !conversation.useMyData }));
    } catch (error) {
      setFailure(failureMessage(error));
    }
  };

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const parsed = ChatSend.safeParse({ text: draft });
    if (!parsed.success) return;
    const { text } = parsed.data;
    counter.current += 1;
    const localId = `local-user-${counter.current}`;
    setFailure("");
    setBusy(true);
    setDraft("");
    setMessages((list) => [...list, { id: localId, role: "user", text }]);
    let reply = "";
    try {
      let id = conversationId;
      if (!id) {
        const created = await createConversation(titleFrom(text), true);
        id = created.id;
        notifyConversationsChanged();
        if (mounted.current) {
          adopted.current = id;
          setConversation(created);
          onConversation(id);
        }
      }
      const done = await streamChat(id, text, (delta) => {
        reply += delta;
        if (mounted.current) setStreaming(reply);
      });
      if (!mounted.current) return notifyConversationsChanged();
      setMessages((list) => [...list, { id: done.messageId, role: "model", text: reply }]);
      setProposals((list) => mergeProposals(list, done.proposals));
      notifyConversationsChanged();
    } catch (error) {
      if (mounted.current) {
        setMessages((list) => list.filter((message) => message.id !== localId));
        setDraft(text);
        setFailure(failureMessage(error));
      }
    } finally {
      if (mounted.current) {
        setStreaming("");
        setBusy(false);
      }
    }
  };

  const decide = async (proposal: Proposal, approve: boolean) => {
    setFailure("");
    setDeciding({ id: proposal.id, phase: approve ? "applying" : "opening" });
    try {
      const decided = await (approve ? approveProposal(proposal.id) : rejectProposal(proposal.id));
      if (!mounted.current) return;
      setProposals((list) => mergeProposals(list, [decided]));
      if (!approve) return setDeciding(null);
      notifyTasksChanged();
      setDeciding({ id: proposal.id, phase: "opening" });
      await new Promise((resolve) => setTimeout(resolve, OPEN_DELAY_MS));
      if (!mounted.current) return;
      setDeciding(null);
      onApplied?.(decided);
    } catch (error) {
      if (mounted.current) {
        setDeciding(null);
        setFailure(error instanceof ApiError && error.status === 404 ? STALE_PROPOSAL : failureMessage(error));
      }
    }
  };

  const submitOnEnter = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  };

  return (
    <section aria-label="Chat" className="chat-page">
      <div ref={setStage} className="chat-stage">
        <div className="chat-scroll">
          {loadingThread && <SkeletonCard className="chat-skeleton" lines={4} />}
          <ul aria-label="Conversation" aria-busy={busy} className="practice-thread">
            {messages.map((message) => (
              <MessageRow key={message.id} message={message} />
            ))}
            {streaming && <MessageRow message={{ id: "streaming", role: "model", text: streaming }} />}
            {busy && !streaming && <ThinkingRow useMyData={conversation?.useMyData ?? true} />}
          </ul>
          {proposals.filter(isShownProposal).map((proposal) => (
            <ProposalView key={proposal.id} proposal={proposal} busy={deciding !== null} phase={deciding?.id === proposal.id && (deciding.phase === "applying" || proposal.status === "approved") ? deciding.phase : "idle"} onDecide={(approve) => void decide(proposal, approve)} />
          ))}
          {failure && <ErrorPlayground message={failure} host={stage} onRetry={() => composer.current?.requestSubmit()} />}
          <div ref={threadEnd} />
        </div>
      </div>
      <div className="chat-footer">
        {conversation && (
          <button type="button" role="switch" aria-checked={conversation.useMyData} className="chat-switch t-footnote" onClick={() => void toggleUseMyData()}>
            <span className="chat-switch-track" aria-hidden="true">
              <span className="chat-switch-knob" />
            </span>
            Use my data
          </button>
        )}
        <form ref={composer} className="chat-composer" aria-label="Send message" onSubmit={(event) => void send(event)}>
          <label htmlFor="chat-message" className="sr-only">
            Message
          </label>
          <textarea
            id="chat-message"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={submitOnEnter}
            className="field-control chat-input"
            rows={1}
            placeholder="Message"
          />
          <button type="submit" className="chat-send" aria-label="Send" disabled={busy}>
            <ArrowUp aria-hidden="true" />
          </button>
        </form>
      </div>
    </section>
  );
};
