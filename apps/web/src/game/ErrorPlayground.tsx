import { useState } from "react";
import { Gamepad2, RotateCw } from "lucide-react";
import { Button } from "../components/Button";
import { BubblePop } from "./BubblePop";
import "./bubble-pop.css";

export const ErrorPlayground = ({ message, onRetry, host }: { message: string; onRetry?: () => void; host?: HTMLElement | null | undefined }) => {
  const [playing, setPlaying] = useState(false);
  return (
    <div className="error-play">
      <p role="alert" className="t-subhead">
        {message}
      </p>
      <div className="error-play-actions">
        {onRetry && (
          <Button className="btn-sm" onClick={onRetry}>
            <RotateCw aria-hidden="true" /> Try again
          </Button>
        )}
        <Button className="btn-sm btn-quiet" onClick={() => setPlaying(true)}>
          <Gamepad2 aria-hidden="true" /> Play Bubble pop
        </Button>
      </div>
      {playing && <BubblePop host={host} onClose={() => setPlaying(false)} />}
    </div>
  );
};
