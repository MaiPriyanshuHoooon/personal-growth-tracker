import { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "motion/react";

export const CountUp = ({ value }: { value: number }) => {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(0);
  const previous = useRef(0);

  useEffect(() => {
    if (reduced) return;
    const controls = animate(previous.current, value, { type: "spring", bounce: 0, duration: 1.1, onUpdate: (v) => setShown(Math.round(v)) });
    previous.current = value;
    return () => controls.stop();
  }, [value, reduced]);

  return <span className="num">{reduced ? value : shown}</span>;
};
