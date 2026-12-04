import { useEffect, useState } from "react";

const STEPS_WITH_DATA = ["Thinking", "Reading your plan", "Writing a reply"];
const STEPS_WITHOUT_DATA = ["Thinking", "Working it out", "Writing a reply"];
const STEP_MS = 3500;

export const ThinkingRow = ({ useMyData }: { useMyData: boolean }) => {
  const steps = useMyData ? STEPS_WITH_DATA : STEPS_WITHOUT_DATA;
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setStep((current) => Math.min(current + 1, steps.length - 1)), STEP_MS);
    return () => window.clearInterval(timer);
  }, [steps.length]);

  return (
    <li role="status" aria-label="Assistant is thinking" className="practice-message chat-message chat-thinking t-body" data-role="model">
      <span className="thinking-orb" aria-hidden="true">
        <span />
        <span />
      </span>
      <span className="chat-thinking-label t-subhead">{steps[step]}…</span>
    </li>
  );
};
