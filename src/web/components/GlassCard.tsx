import * as React from "react";

export interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
  padding?: "none" | "sm" | "md" | "lg";
  className?: string;
}

export function GlassCard({
  children,
  padding = "md",
  className,
  ...props
}: GlassCardProps) {
  return (
    <div
      className={[
        "glass-card",
        `glass-card--pad-${padding}`,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {children}
    </div>
  );
}
