import * as React from "react";

export interface ShellProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
  maxWidth?: "sm" | "md" | "lg" | "xl" | "none";
  padding?: "none" | "sm" | "md" | "lg";
  className?: string;
}

export function Shell({
  children,
  maxWidth = "md",
  padding = "md",
  className,
  ...props
}: ShellProps) {
  return (
    <div
      className={[
        "shell",
        `shell--max-${maxWidth}`,
        `shell--pad-${padding}`,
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

export interface PageHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}

export function PageHeader({
  title,
  subtitle,
  actions,
  className,
  ...props
}: PageHeaderProps) {
  return (
    <div className={["page-header", className].filter(Boolean).join(" ")} {...props}>
      <h1 className="page-header__title">{title}</h1>
      {subtitle && <p className="page-header__subtitle">{subtitle}</p>}
      {actions && (
        <div className="page-header__actions">{actions}</div>
      )}
    </div>
  );
}
