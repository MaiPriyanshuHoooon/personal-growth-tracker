import { useId, useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";

type Props = { label: string; error?: string; revealable?: boolean } & ComponentProps<"input">;

export const TextField = ({ label, error, revealable = false, className = "", type, ...input }: Props) => {
  const id = useId();
  const errorId = `${id}-error`;
  const [shown, setShown] = useState(false);
  const control = (
    <input
      id={id}
      className={`field-control ${className}`}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
      type={revealable && shown ? "text" : type}
      {...input}
    />
  );
  return (
    <div className="field">
      <label htmlFor={id} className="field-label t-footnote">
        {label}
      </label>
      {revealable ? (
        <div className="field-reveal">
          {control}
          <button
            type="button"
            className="field-eye"
            aria-label={shown ? "Hide password" : "Show password"}
            aria-pressed={shown}
            aria-controls={id}
            onClick={() => setShown((value) => !value)}
          >
            {shown ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </button>
        </div>
      ) : (
        control
      )}
      {error && (
        <p id={errorId} className="field-error t-footnote">
          {error}
        </p>
      )}
    </div>
  );
};
