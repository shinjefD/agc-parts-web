import * as React from "react";
import { Icon, type IconName } from "./Icon";

export interface GlassButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children?: React.ReactNode;
  variant?: "primary" | "secondary" | "danger" | "success" | "ghost";
  size?: "sm" | "md" | "lg";
  isLoading?: boolean;
  block?: boolean;
  icon?: IconName;
  className?: string;
}

export function GlassButton({
  children,
  variant = "primary",
  size = "md",
  isLoading = false,
  block = false,
  icon,
  className,
  type = "button",
  disabled,
  ...props
}: GlassButtonProps) {
  return (
    <button
      type={type}
      className={[
        "glass-button",
        `glass-button--variant-${variant}`,
        `glass-button--size-${size}`,
        block && "glass-button--block",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {isLoading ? (
        <span className="glass-button__spinner" aria-hidden="true" />
      ) : (
        icon && <Icon name={icon} size={size === "sm" ? 14 : 16} />
      )}
      {children}
    </button>
  );
}
