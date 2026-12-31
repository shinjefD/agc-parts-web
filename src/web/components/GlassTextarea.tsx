import * as React from "react";

export interface GlassTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
  helper?: string;
  className?: string;
}

export function GlassTextarea({
  label,
  hint,
  error,
  helper,
  className,
  id,
  ...props
}: GlassTextareaProps) {
  const generatedId = React.useId();
  const textareaId = id ?? `agc-textarea-${generatedId}`;
  const messageId = `${textareaId}-message`;
  const message = error || helper;

  return (
    <div
      className={["glass-textarea-wrapper", className].filter(Boolean).join(" ")}
    >
      {label && (
        <label className="glass-textarea__label" htmlFor={textareaId}>
          <span>{label}</span>
          {hint && <span className="glass-textarea__label-hint">{hint}</span>}
        </label>
      )}
      <textarea
        id={textareaId}
        className={[
          "glass-textarea",
          error && "glass-textarea--error",
        ]
          .filter(Boolean)
          .join(" ")}
        aria-invalid={error ? true : undefined}
        aria-describedby={message ? messageId : undefined}
        {...props}
      />
      {error && (
        <p id={messageId} className="glass-textarea__error" role="alert">
          {error}
        </p>
      )}
      {helper && !error && (
        <p id={messageId} className="glass-textarea__helper">
          {helper}
        </p>
      )}
    </div>
  );
}
