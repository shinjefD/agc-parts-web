import * as React from "react";

export type BadgeTone =
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "violet"
  | "neutral";

export interface GlassBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  plain?: boolean;
  children?: React.ReactNode;
}

export function GlassBadge({
  tone = "neutral",
  plain = false,
  children,
  className,
  ...props
}: GlassBadgeProps) {
  return (
    <span
      className={[
        "badge",
        `badge--${tone}`,
        plain && "badge--plain",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {children}
    </span>
  );
}
