import * as React from "react";
import { Icon } from "./Icon";

export interface GlassSelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  helper?: string;
  className?: string;
}

export function GlassSelect({
  label,
  hint,
  error,
  helper,
  className,
  id,
  children,
  ...props
}: GlassSelectProps) {
  const generatedId = React.useId();
  const selectId = id ?? `agc-select-${generatedId}`;
  const messageId = `${selectId}-message`;
  const message = error || helper;

  return (
    <div
      className={["glass-select-wrapper", className].filter(Boolean).join(" ")}
    >
      {label && (
        <label className="glass-select__label" htmlFor={selectId}>
          <span>{label}</span>
          {hint && <span className="glass-select__label-hint">{hint}</span>}
        </label>
      )}
      <div className="glass-select-control">
        <select
          id={selectId}
          className={[
            "glass-select",
            error && "glass-select--error",
          ]
            .filter(Boolean)
            .join(" ")}
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? messageId : undefined}
          {...props}
        >
          {children}
        </select>
        <Icon
          name="chevron"
          size={15}
          className="glass-field-icon glass-field-icon--end"
        />
      </div>
      {error && (
        <p id={messageId} className="glass-select__error" role="alert">
          {error}
        </p>
      )}
      {helper && !error && (
        <p id={messageId} className="glass-select__helper">
          {helper}
        </p>
      )}
    </div>
  );
}
