import * as React from "react";
import { Icon, type IconName } from "./Icon";

export interface GlassInputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  helper?: string;
  startIcon?: IconName;
  endIcon?: IconName;
  currency?: string;
  className?: string;
}

export function GlassInput({
  label,
  hint,
  error,
  helper,
  startIcon,
  endIcon,
  currency,
  className,
  id,
  ...props
}: GlassInputProps) {
  const generatedId = React.useId();
  const inputId = id ?? `agc-input-${generatedId}`;
  const messageId = `${inputId}-message`;
  const message = error || helper;

  return (
    <div
      className={["glass-input-wrapper", className].filter(Boolean).join(" ")}
    >
      {label && (
        <label className="glass-input__label" htmlFor={inputId}>
          <span>{label}</span>
          {hint && <span className="glass-input__label-hint">{hint}</span>}
        </label>
      )}
      <div className="glass-input-control">
        {startIcon && (
          <Icon
            name={startIcon}
            size={16}
            className="glass-field-icon glass-field-icon--start"
          />
        )}
        {currency && <span className="glass-currency-prefix">{currency}</span>}
        <input
          id={inputId}
          className={[
            "glass-input",
            error && "glass-input--error",
            startIcon && "glass-input--has-start",
            endIcon && "glass-input--has-end",
            currency && "glass-input--has-currency",
          ]
            .filter(Boolean)
            .join(" ")}
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? messageId : undefined}
          {...props}
        />
        {endIcon && (
          <Icon
            name={endIcon}
            size={16}
            className="glass-field-icon glass-field-icon--end"
          />
        )}
      </div>
      {error && (
        <p id={messageId} className="glass-input__error" role="alert">
          {error}
        </p>
      )}
      {helper && !error && (
        <p id={messageId} className="glass-input__helper">
          {helper}
        </p>
      )}
    </div>
  );
}
