import * as React from "react";

export interface GlassInputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helper?: string;
  className?: string;
}

export function GlassInput({
  label,
  error,
  helper,
  className,
  ...props
}: GlassInputProps) {
  const generatedId = React.useId();
  const inputId = props.id ?? `agc-input-${generatedId}`;

  return (
    <div className={["glass-input-wrapper", className].filter(Boolean).join(" ")}>
      {label && (
        <label className="glass-input__label" htmlFor={inputId}>
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={[
          "glass-input",
          error && "glass-input--error",
        ]
          .filter(Boolean)
          .join(" ")}
        {...props}
      />
      {error && (
        <p className="glass-input__error">{error}</p>
      )}
      {helper && !error && (
        <p className="glass-input__helper">{helper}</p>
      )}
    </div>
  );
}
