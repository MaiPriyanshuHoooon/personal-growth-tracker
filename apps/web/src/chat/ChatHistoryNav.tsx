import { useEffect, useState } from "react";
import type { Conversation } from "@pgt/contracts";
import { Plus } from "lucide-react";
import { clearApiCache, listConversations } from "../lib/api";
import { CONVERSATIONS_CHANGED } from "./conversationsChanged";
import "./chat.css";

export { notifyConversationsChanged } from "./conversationsChanged";

type Props = { activeId: string | null; onOpen: (id: string | null) => void };

export const ChatHistoryNav = ({ activeId, onOpen }: Props) => {
  const [conversations, setConversations] = useState<Conversation[]>([]);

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
    const reload = () => {
      clearApiCache();
      load();
    };
    load();
    window.addEventListener(CONVERSATIONS_CHANGED, reload);
    return () => {
      live = false;
      window.removeEventListener(CONVERSATIONS_CHANGED, reload);
    };
  }, []);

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
          <li key={conversation.id}>
            <button
              type="button"
              className="chat-history-item t-callout"
              title={conversation.title}
              aria-current={conversation.id === activeId ? "page" : undefined}
              onClick={() => onOpen(conversation.id)}
            >
              <span className="chat-history-title">{conversation.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
};
