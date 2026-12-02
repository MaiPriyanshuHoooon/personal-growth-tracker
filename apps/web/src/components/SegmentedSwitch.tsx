import { useRef, type KeyboardEvent } from "react";

type Option<T extends string> = { value: T; label: string };

export const SegmentedSwitch = <T extends string>({ label, options, value, onChoose, className = "" }: { label: string; options: readonly Option<T>[]; value: T; onChoose: (value: T) => void; className?: string }) => {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    const target = options[next];
    if (target) onChoose(target.value);
    refs.current[next]?.focus();
  };

  return (
    <div role="radiogroup" aria-label={label} className={`seg-switch ${className}`}>
      {options.map((option, index) => (
        <button
          key={option.value}
          ref={(node) => {
            refs.current[index] = node;
          }}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          tabIndex={option.value === value ? 0 : -1}
          onClick={() => onChoose(option.value)}
          onKeyDown={(event) => onKeyDown(event, index)}
          className="seg-switch-opt"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
};
