import { motion, useReducedMotion } from "motion/react";
import { Button } from "./Button";
import { settle } from "../lib/motion";

export const UndoToast = ({ message, onUndo }: { message: string | null; onUndo: () => void }) => {
  const reduced = useReducedMotion();
  return (
    <div aria-live="polite" className="toast-region">
      {message !== null && (
        <motion.div
          className="toast"
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={settle}
        >
          <span className="t-subhead">{message}</span>
          <Button onClick={onUndo}>Undo</Button>
        </motion.div>
      )}
    </div>
  );
};
