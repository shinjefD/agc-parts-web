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
  return (
    <div className={["glass-input-wrapper", className].filter(Boolean).join(" ")}>
      {label && (
        <label className="glass-input__label" htmlFor={props.id}>
          {label}
        </label>
      )}
      <input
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
