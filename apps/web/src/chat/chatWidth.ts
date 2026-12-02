import { useState } from "react";

export const chatWidthMin = 320;
export const chatWidthMax = 640;
const chatWidthDefault = 400;
const storageKey = "pgt-chat-width";

const clamp = (value: number) => Math.min(chatWidthMax, Math.max(chatWidthMin, Math.round(value)));

const read = () => {
  try {
    const stored = Number(localStorage.getItem(storageKey));
    return Number.isFinite(stored) && stored > 0 ? clamp(stored) : chatWidthDefault;
  } catch {
    return chatWidthDefault;
  }
};

export const useChatWidth = () => {
  const [width, setWidth] = useState(read);

  const update = (next: number, persist = true) => {
    const clamped = clamp(next);
    setWidth(clamped);
    if (!persist) return;
    try {
      localStorage.setItem(storageKey, String(clamped));
    } catch {
      void 0;
    }
  };

  return [width, update] as const;
};
