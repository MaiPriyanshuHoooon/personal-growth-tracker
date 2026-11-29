import { useId, type ComponentProps } from "react";

type Props = { label: string; error?: string } & ComponentProps<"input">;

export const TextField = ({ label, error, className = "", ...input }: Props) => {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="field">
      <label htmlFor={id} className="field-label t-footnote">
        {label}
      </label>
      <input
        id={id}
        className={`field-control ${className}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...input}
      />
      {error && (
        <p id={errorId} className="field-error t-footnote">
          {error}
        </p>
      )}
    </div>
  );
};
