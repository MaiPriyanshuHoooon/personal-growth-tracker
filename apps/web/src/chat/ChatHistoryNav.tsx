import { useEffect, useState, type FormEvent } from "react";
import type { Conversation } from "@pgt/contracts";
import { MoreHorizontal, Plus } from "lucide-react";
import {
  deleteConversation,
  listConversations,
  updateConversation,
} from "../lib/api";
import { CONVERSATIONS_CHANGED } from "./conversationsChanged";
import "./chat.css";

export { notifyConversationsChanged } from "./conversationsChanged";

type Props = { activeId: string | null; onOpen: (id: string | null) => void };

type RowMode = { id: string; mode: "menu" | "rename" | "confirm" } | null;

export const ChatHistoryNav = ({ activeId, onOpen }: Props) => {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [row, setRow] = useState<RowMode>(null);
  const [failure, setFailure] = useState("");

  useEffect(() => {
    let live = true;
    const load = () => {
      listConversations().then(
        (list) => {
          if (live) setConversations(list);
        },
        () => undefined,
      );
    };
    load();
    window.addEventListener(CONVERSATIONS_CHANGED, load);
    return () => {
      live = false;
      window.removeEventListener(CONVERSATIONS_CHANGED, load);
    };
  }, []);

  const modeOf = (id: string) => (row?.id === id ? row.mode : null);

  const rename = async (
    event: FormEvent<HTMLFormElement>,
    conversation: Conversation,
  ) => {
    event.preventDefault();
    const title = String(
      new FormData(event.currentTarget).get("title") ?? "",
    ).trim();
    setRow(null);
    if (!title || title === conversation.title) return;
    setFailure("");
    try {
      const saved = await updateConversation(conversation.id, { title });
      setConversations((list) =>
        list.map((item) => (item.id === saved.id ? saved : item)),
      );
    } catch {
      setFailure("Couldn't rename that chat.");
    }
  };

  const remove = async (conversation: Conversation) => {
    setRow(null);
    setFailure("");
    try {
      await deleteConversation(conversation.id);
      setConversations((list) =>
        list.filter((item) => item.id !== conversation.id),
      );
      if (conversation.id === activeId) onOpen(null);
    } catch {
      setFailure("Couldn't delete that chat.");
    }
  };

  const newestFirst = [...conversations].sort(
    (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
  );

  return (
    <nav aria-label="Chat history" className="chat-history">
      <ul className="chat-history-list">
        <li>
          <button
            type="button"
            className="chat-history-item t-callout"
            aria-current={activeId === null ? "page" : undefined}
            onClick={() => onOpen(null)}
          >
            <Plus aria-hidden="true" />
            New chat
          </button>
        </li>
        {newestFirst.map((conversation) => (
          <li key={conversation.id} className="chat-history-row">
            {modeOf(conversation.id) === "rename" ? (
              <form
                className="chat-history-rename"
                onSubmit={(event) => void rename(event, conversation)}
              >
                <input
                  name="title"
                  aria-label="Chat name"
                  className="field-control t-callout"
                  defaultValue={conversation.title}
                  maxLength={120}
                  autoFocus
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setRow(null);
                  }}
                />
              </form>
            ) : (
              <>
                <button
                  type="button"
                  className="chat-history-item t-callout"
                  title={conversation.title}
                  aria-current={
                    conversation.id === activeId ? "page" : undefined
                  }
                  onClick={() => onOpen(conversation.id)}
                >
                  <span className="chat-history-title">
                    {conversation.title}
                  </span>
                </button>
                <button
                  type="button"
                  className="chat-history-more"
                  aria-label={`Options for ${conversation.title}`}
                  aria-expanded={modeOf(conversation.id) === "menu"}
                  onClick={() =>
                    setRow(
                      modeOf(conversation.id) === "menu"
                        ? null
                        : { id: conversation.id, mode: "menu" },
                    )
                  }
                >
                  <MoreHorizontal aria-hidden="true" />
                </button>
              </>
            )}
            {modeOf(conversation.id) === "menu" && (
              <div className="chat-history-actions">
                <button
                  type="button"
                  className="chat-history-action t-footnote"
                  onClick={() =>
                    setRow({ id: conversation.id, mode: "rename" })
                  }
                >
                  Rename
                </button>
                <button
                  type="button"
                  className="chat-history-action is-danger t-footnote"
                  onClick={() =>
                    setRow({ id: conversation.id, mode: "confirm" })
                  }
                >
                  Delete
                </button>
              </div>
            )}
            {modeOf(conversation.id) === "confirm" && (
              <div
                role="group"
                aria-label={`Delete ${conversation.title}?`}
                className="chat-history-actions"
              >
                <span className="t-footnote c-2">Delete for good?</span>
                <button
                  type="button"
                  className="chat-history-action is-danger t-footnote"
                  onClick={() => void remove(conversation)}
                >
                  Delete chat
                </button>
                <button
                  type="button"
                  className="chat-history-action t-footnote"
                  onClick={() => setRow(null)}
                >
                  Cancel
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {failure && (
        <p role="alert" className="t-footnote chat-error">
          {failure}
        </p>
      )}
    </nav>
  );
};
