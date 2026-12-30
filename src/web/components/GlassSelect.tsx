import * as React from "react";

export interface GlassSelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helper?: string;
  className?: string;
}

export function GlassSelect({
  label,
  error,
  helper,
  className,
  ...props
}: GlassSelectProps) {
  const generatedId = React.useId();
  const selectId = props.id ?? `agc-select-${generatedId}`;

  return (
    <div className={["glass-select-wrapper", className].filter(Boolean).join(" ")}>
      {label && (
        <label className="glass-select__label" htmlFor={selectId}>
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={[
          "glass-select",
          error && "glass-select--error",
        ]
          .filter(Boolean)
          .join(" ")}
        {...props}
      />
      {error && (
        <p className="glass-select__error">{error}</p>
      )}
      {helper && !error && (
        <p className="glass-select__helper">{helper}</p>
      )}
    </div>
  );
}
