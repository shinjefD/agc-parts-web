import * as React from "react";

export interface SkeletonProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: "text" | "title" | "rect" | "circle" | "badge";
  width?: string | number;
  height?: string | number;
}

export function Skeleton({
  variant = "text",
  width,
  height,
  className,
  style,
  ...props
}: SkeletonProps) {
  return (
    <span
      className={["skeleton", `skeleton--${variant}`, className]
        .filter(Boolean)
        .join(" ")}
      style={{ width, height, ...style }}
      aria-hidden="true"
      {...props}
    />
  );
}

export function SkeletonText({
  lines = 3,
  className,
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <span
      className={["skeleton-text", className].filter(Boolean).join(" ")}
      aria-hidden="true"
    >
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton
          key={index}
          variant="text"
          width={index === lines - 1 && lines > 1 ? "62%" : "100%"}
        />
      ))}
    </span>
  );
}

export function SkeletonTable({
  rows = 6,
  columns = 5,
  className,
}: {
  rows?: number;
  columns?: number;
  className?: string;
}) {
  return (
    <div
      className={["skeleton-table", className].filter(Boolean).join(" ")}
      role="status"
      aria-label="Loading data"
    >
      {Array.from({ length: rows }, (_, rowIndex) => (
        <div className="skeleton-table__row" key={rowIndex}>
          {Array.from({ length: columns }, (_, colIndex) => (
            <Skeleton
              key={colIndex}
              variant={rowIndex === 0 ? "badge" : "text"}
              width={rowIndex === 0 ? "70%" : undefined}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div
      className={["skeleton-card", className].filter(Boolean).join(" ")}
      role="status"
      aria-label="Loading content"
    >
      <Skeleton variant="badge" width="34%" />
      <Skeleton variant="title" width="58%" />
      <SkeletonText lines={3} />
    </div>
  );
}
