import { RotateCw } from "lucide-react";
import { Button } from "../components/Button";
import { BubblePop } from "./BubblePop";
import "./bubble-pop.css";

export const ErrorPlayground = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div className="error-play">
    <div className="error-play-head">
      <p role="alert" className="t-subhead">
        {message}
      </p>
      {onRetry && (
        <Button className="btn-sm" onClick={onRetry}>
          <RotateCw aria-hidden="true" /> Try again
        </Button>
      )}
    </div>
    <BubblePop />
  </div>
);
