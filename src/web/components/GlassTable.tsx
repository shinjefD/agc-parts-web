import * as React from "react";

export interface GlassTableProps extends React.HTMLAttributes<HTMLTableElement> {
  children?: React.ReactNode;
  className?: string;
  caption?: string;
}

export function GlassTable({
  children,
  className,
  caption,
  ...props
}: GlassTableProps) {
  return (
    <div className="glass-table-wrapper">
      {caption && <caption className="glass-table__caption">{caption}</caption>}
      <table className={["glass-table", className].filter(Boolean).join(" ")} {...props}>
        {children}
      </table>
    </div>
  );
}

export interface GlassTableHeadProps extends React.HTMLAttributes<HTMLTableSectionElement> {
  children?: React.ReactNode;
}

export function GlassTableHead({ children, ...props }: GlassTableHeadProps) {
  return <thead className="glass-table__head" {...props}>{children}</thead>;
}

export interface GlassTableBodyProps extends React.HTMLAttributes<HTMLTableSectionElement> {
  children?: React.ReactNode;
}

export function GlassTableBody({ children, ...props }: GlassTableBodyProps) {
  return <tbody className="glass-table__body" {...props}>{children}</tbody>;
}

export interface GlassTableRowProps extends React.HTMLAttributes<HTMLTableRowElement> {
  children?: React.ReactNode;
}

export function GlassTableRow({ children, ...props }: GlassTableRowProps) {
  return <tr className="glass-table__row" {...props}>{children}</tr>;
}

export interface GlassTableHeaderProps extends React.HTMLAttributes<HTMLTableCellElement> {
  children?: React.ReactNode;
}

export function GlassTableHeader({ children, ...props }: GlassTableHeaderProps) {
  return <th className="glass-table__header" {...props}>{children}</th>;
}

export interface GlassTableCellProps extends React.HTMLAttributes<HTMLTableCellElement> {
  children?: React.ReactNode;
}

export function GlassTableCell({ children, ...props }: GlassTableCellProps) {
  return <td className="glass-table__cell" {...props}>{children}</td>;
}
