import * as React from "react";

export interface GlassTableProps extends React.HTMLAttributes<HTMLTableElement> {
  children?: React.ReactNode;
  className?: string;
  caption?: string;
  wrapperClassName?: string;
}

export function GlassTable({
  children,
  className,
  caption,
  wrapperClassName,
  ...props
}: GlassTableProps) {
  return (
    <div
      className={["glass-table-wrapper", wrapperClassName]
        .filter(Boolean)
        .join(" ")}
    >
      <table
        className={["glass-table", className].filter(Boolean).join(" ")}
        {...props}
      >
        {caption && <caption className="glass-table__caption">{caption}</caption>}
        {children}
      </table>
    </div>
  );
}

export interface GlassTableHeadProps
  extends React.HTMLAttributes<HTMLTableSectionElement> {
  children?: React.ReactNode;
}

export function GlassTableHead({
  children,
  className,
  ...props
}: GlassTableHeadProps) {
  return (
    <thead
      className={["glass-table__head", className].filter(Boolean).join(" ")}
      {...props}
    >
      {children}
    </thead>
  );
}

export interface GlassTableBodyProps
  extends React.HTMLAttributes<HTMLTableSectionElement> {
  children?: React.ReactNode;
}

export function GlassTableBody({
  children,
  className,
  ...props
}: GlassTableBodyProps) {
  return (
    <tbody
      className={["glass-table__body", className].filter(Boolean).join(" ")}
      {...props}
    >
      {children}
    </tbody>
  );
}

export interface GlassTableRowProps
  extends React.HTMLAttributes<HTMLTableRowElement> {
  children?: React.ReactNode;
}

export function GlassTableRow({
  children,
  className,
  ...props
}: GlassTableRowProps) {
  return (
    <tr
      className={["glass-table__row", className].filter(Boolean).join(" ")}
      {...props}
    >
      {children}
    </tr>
  );
}

export interface GlassTableHeaderProps
  extends React.ThHTMLAttributes<HTMLTableCellElement> {
  children?: React.ReactNode;
  numeric?: boolean;
}

export function GlassTableHeader({
  children,
  className,
  numeric = false,
  ...props
}: GlassTableHeaderProps) {
  return (
    <th
      className={[
        "glass-table__header",
        numeric && "glass-table__header--numeric",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {children}
    </th>
  );
}

export interface GlassTableCellProps
  extends React.TdHTMLAttributes<HTMLTableCellElement> {
  children?: React.ReactNode;
  numeric?: boolean;
  label?: string;
}

export function GlassTableCell({
  children,
  className,
  numeric = false,
  label,
  ...props
}: GlassTableCellProps) {
  return (
    <td
      className={[
        "glass-table__cell",
        numeric && "glass-table__cell--numeric",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      data-label={label}
      {...props}
    >
      {children}
    </td>
  );
}
