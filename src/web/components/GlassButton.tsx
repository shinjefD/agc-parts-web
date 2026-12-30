import * as React from "react";

export interface GlassButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children?: React.ReactNode;
  variant?: "primary" | "secondary" | "danger" | "success" | "ghost";
  size?: "sm" | "md";
  isLoading?: boolean;
  className?: string;
}

export function GlassButton({
  children,
  variant = "primary",
  size = "md",
  isLoading = false,
  className,
  ...props
}: GlassButtonProps) {
  return (
    <button
      className={[
        "glass-button",
        `glass-button--variant-${variant}`,
        `glass-button--size-${size}`,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      disabled={props.disabled || isLoading}
      {...props}
    >
      {isLoading && (
        <span className="glass-button__spinner" aria-hidden="true" />
      )}
      {children}
    </button>
  );
}
