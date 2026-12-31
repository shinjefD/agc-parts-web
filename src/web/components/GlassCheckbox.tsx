import * as React from "react";

export interface GlassCheckboxProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: React.ReactNode;
  description?: string;
  error?: string;
  className?: string;
}

export function GlassCheckbox({
  label,
  description,
  error,
  className,
  id,
  ...props
}: GlassCheckboxProps) {
  const generatedId = React.useId();
  const inputId = id ?? `agc-checkbox-${generatedId}`;
  const messageId = `${inputId}-message`;
  const message = error || description;

  return (
    <label
      className={[
        "checkbox-field",
        error && "checkbox-field--error",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      htmlFor={inputId}
    >
      <input
        id={inputId}
        type="checkbox"
        className="checkbox-input"
        aria-invalid={error ? true : undefined}
        aria-describedby={message ? messageId : undefined}
        {...props}
      />
      <span className="checkbox-copy">
        <span className="checkbox-label">{label}</span>
        {error && (
          <span id={messageId} className="checkbox-error" role="alert">
            {error}
          </span>
        )}
        {description && !error && (
          <span id={messageId} className="checkbox-description">
            {description}
          </span>
        )}
      </span>
    </label>
  );
}
