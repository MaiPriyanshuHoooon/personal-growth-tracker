import { Suspense, lazy, useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import { X } from "lucide-react";
import { motion } from "motion/react";
import { Button } from "../components/Button";
import { SkeletonCard } from "../components/SkeletonCard";
import { settle } from "../lib/motion";
import { useMotionAllowed } from "../lib/useMotionAllowed";
import { chatWidthMax, chatWidthMin } from "./chatWidth";

const ChatPage = lazy(() => import("./ChatPage").then((m) => ({ default: m.ChatPage })));

const keyStep = 16;

const ResizeHandle = ({ width, onResize }: { width: number; onResize: (width: number, persist?: boolean) => void }) => {
  const drag = useRef<{ startX: number; startWidth: number } | null>(null);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { startX: event.clientX, startWidth: width };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current) onResize(drag.current.startWidth + drag.current.startX - event.clientX, false);
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    onResize(drag.current.startWidth + drag.current.startX - event.clientX);
    drag.current = null;
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const next = event.key === "ArrowLeft" ? width + keyStep : event.key === "ArrowRight" ? width - keyStep : event.key === "Home" ? chatWidthMin : event.key === "End" ? chatWidthMax : null;
    if (next === null) return;
    event.preventDefault();
    onResize(next);
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize chat"
      aria-valuemin={chatWidthMin}
      aria-valuemax={chatWidthMax}
      aria-valuenow={width}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (drag.current = null)}
      onKeyDown={onKeyDown}
      className="chat-handle"
    />
  );
};

type Props = { width: number; onResize: (width: number, persist?: boolean) => void; onClose: () => void };

export const ChatPanel = ({ width, onResize, onClose }: Props) => {
  const ref = useRef<HTMLElement>(null);
  const motionAllowed = useMotionAllowed();

  useEffect(() => {
    ref.current?.focus();
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    onClose();
  };

  return (
    <motion.aside
      ref={ref}
      role="complementary"
      aria-label="Chat"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      initial={motionAllowed() ? { opacity: 0, x: 24 } : false}
      animate={{ opacity: 1, x: 0 }}
      transition={settle}
      className="chat-panel"
    >
      <ResizeHandle width={width} onResize={onResize} />
      <div className="chat-panel-bar">
        <Button className="btn-quiet btn-sm" aria-label="Close chat" onClick={onClose}>
          <X aria-hidden="true" className="btn-icon" />
          Close
        </Button>
      </div>
      <div className="chat-panel-body">
        <Suspense fallback={<SkeletonCard />}>
          <ChatPage />
        </Suspense>
      </div>
    </motion.aside>
  );
};
