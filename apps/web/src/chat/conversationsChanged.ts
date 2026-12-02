export const CONVERSATIONS_CHANGED = "pgt:conversations-changed";

export const notifyConversationsChanged = () => window.dispatchEvent(new Event(CONVERSATIONS_CHANGED));
