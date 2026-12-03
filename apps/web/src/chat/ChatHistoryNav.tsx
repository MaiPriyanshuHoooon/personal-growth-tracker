import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import type { Conversation } from "@pgt/contracts";
import { MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { deleteConversation, listConversations, updateConversation } from "../lib/api";
import { CONVERSATIONS_CHANGED } from "./conversationsChanged";
import "./chat.css";

export { notifyConversationsChanged } from "./conversationsChanged";

type Props = { activeId: string | null; onOpen: (id: string | null) => void };

type RowMode = { id: string; mode: "menu" | "rename" | "confirm"; anchor?: DOMRect } | null;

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

  const menu = useRef<HTMLDivElement>(null);
  const modeOf = (id: string) => (row?.id === id ? row.mode : null);
  const confirming = row?.mode === "confirm" ? conversations.find((conversation) => conversation.id === row.id) : undefined;
  const menuOpen = row?.mode === "menu";

  useEffect(() => {
    if (!menuOpen) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menu.current?.contains(target) || (target instanceof Element && target.closest("[aria-haspopup='menu']"))) return;
      setRow(null);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [menuOpen]);

  const rename = async (event: FormEvent<HTMLFormElement>, conversation: Conversation) => {
    event.preventDefault();
    const title = String(new FormData(event.currentTarget).get("title") ?? "").trim();
    setRow(null);
    if (!title || title === conversation.title) return;
    setFailure("");
    try {
      const saved = await updateConversation(conversation.id, { title });
      setConversations((list) => list.map((item) => (item.id === saved.id ? saved : item)));
    } catch {
      setFailure("Couldn't rename that chat.");
    }
  };

  const remove = async (conversation: Conversation) => {
    setRow(null);
    setFailure("");
    try {
      await deleteConversation(conversation.id);
      setConversations((list) => list.filter((item) => item.id !== conversation.id));
      if (conversation.id === activeId) onOpen(null);
    } catch {
      setFailure("Couldn't delete that chat.");
    }
  };

  const newestFirst = [...conversations].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

  return (
    <nav aria-label="Chat history" className="chat-history">
      <ul className="chat-history-list">
        <li>
          <button type="button" className="chat-history-item t-callout" aria-current={activeId === null ? "page" : undefined} onClick={() => onOpen(null)}>
            <Plus aria-hidden="true" />
            New chat
          </button>
        </li>
        {newestFirst.map((conversation) => (
          <li key={conversation.id} className="chat-history-row">
            {modeOf(conversation.id) === "rename" ? (
              <form className="chat-history-rename" onSubmit={(event) => void rename(event, conversation)}>
                <input
                  name="title"
                  aria-label="Chat name"
                  className="field-control t-callout"
                  defaultValue={conversation.title}
                  maxLength={120}
                  autoFocus
                  onFocus={(event) => event.currentTarget.select()}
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
                  aria-current={conversation.id === activeId ? "page" : undefined}
                  onClick={() => onOpen(conversation.id)}
                >
                  <span className="chat-history-title">{conversation.title}</span>
                </button>
                <button
                  type="button"
                  className="chat-history-more"
                  aria-label={`Options for ${conversation.title}`}
                  aria-haspopup="menu"
                  aria-expanded={modeOf(conversation.id) === "menu"}
                  onClick={(event) =>
                    setRow(
                      modeOf(conversation.id) === "menu" ? null : { id: conversation.id, mode: "menu", anchor: event.currentTarget.getBoundingClientRect() },
                    )
                  }
                >
                  <MoreHorizontal aria-hidden="true" />
                </button>
              </>
            )}
            {modeOf(conversation.id) === "menu" &&
              createPortal(
                <div
                  ref={menu}
                  style={row?.anchor ? { top: row.anchor.bottom + 4, left: Math.max(8, row.anchor.right - 176) } : undefined}
                  role="menu"
                  aria-label={`Options for ${conversation.title}`}
                  className="chat-menu"
                  onKeyDown={(event) => {
                    if (event.key === "Escape") setRow(null);
                  }}
                >
                  <button
                    type="button"
                    role="menuitem"
                    autoFocus
                    className="chat-menu-item t-callout"
                    onClick={() => setRow({ id: conversation.id, mode: "rename" })}
                  >
                    <Pencil aria-hidden="true" />
                    Rename
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="chat-menu-item is-danger t-callout"
                    onClick={() => setRow({ id: conversation.id, mode: "confirm" })}
                  >
                    <Trash2 aria-hidden="true" />
                    Delete
                  </button>
                </div>,
                document.body,
              )}
          </li>
        ))}
      </ul>
      {confirming &&
        createPortal(
          <div className="chat-dialog-backdrop" onPointerDown={(event) => event.target === event.currentTarget && setRow(null)}>
            <div role="alertdialog" aria-modal="true" aria-labelledby="chat-delete-title" aria-describedby="chat-delete-body" className="chat-dialog">
              <h2 id="chat-delete-title" className="t-headline">
                Delete chat?
              </h2>
              <p id="chat-delete-body" className="t-subhead c-2">
                This will delete <strong>{confirming.title}</strong> and its messages.
              </p>
              <div className="chat-dialog-actions">
                <button type="button" autoFocus className="chat-dialog-button t-callout" onClick={() => setRow(null)}>
                  Cancel
                </button>
                <button type="button" className="chat-dialog-button is-danger t-callout" onClick={() => void remove(confirming)}>
                  Delete
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
      {failure && (
        <p role="alert" className="t-footnote chat-error">
          {failure}
        </p>
      )}
    </nav>
  );
};
