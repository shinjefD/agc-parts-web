import * as React from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../auth";

export interface ShellProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
  maxWidth?: "sm" | "md" | "lg" | "xl" | "none";
  padding?: "none" | "sm" | "md" | "lg";
  className?: string;
  showNav?: boolean;
}

const ADMIN_LINKS = [
  { to: "/", label: "Dashboard" },
  { to: "/pricelist", label: "Pricelist" },
  { to: "/stocks", label: "Stocks" },
  { to: "/customers", label: "Customers" },
  { to: "/receipts", label: "Receipts" },
  { to: "/invoices", label: "Invoices" },
] as const;

const ENCODER_LINKS = [
  { to: "/pricelist", label: "Pricelist" },
  { to: "/stocks", label: "Stocks" },
  { to: "/customers", label: "Customers" },
  { to: "/new-sale", label: "New Sale" },
] as const;

function Nav({ isAdmin }: { isAdmin: boolean }) {
  const { logout } = useAuth();
  const links = isAdmin ? ADMIN_LINKS : ENCODER_LINKS;

  const handleLogout = async () => {
    await logout();
  };

  return (
    <nav
      style={{
        background: "#0f172a",
        borderBottom: "1px solid #334155",
        position: "sticky",
        top: 0,
        zIndex: 40,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "1rem", padding: "0.75rem 1rem", flexWrap: "wrap" }}>
        <span style={{ fontWeight: "600", color: "#f8fafc", fontSize: "1.1rem" }}>
          AGC Parts
        </span>
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.to === "/"}
            className={({ isActive }) =>
              isActive
                ? "text-blue-400 font-medium"
                : "text-slate-300 hover:text-white"
            }
            style={{
              textDecoration: "none",
              padding: "0.5rem 0.75rem",
              borderRadius: "0.5rem",
              fontSize: "0.9rem",
            }}
          >
            {link.label}
          </NavLink>
        ))}
        <button
          onClick={handleLogout}
          style={{
            marginLeft: "auto",
            color: "#94a3b8",
            textDecoration: "none",
            padding: "0.5rem 0.75rem",
            borderRadius: "0.5rem",
            fontSize: "0.9rem",
            border: "1px solid #334155",
            background: "rgba(255, 255, 255, 0.05)",
            cursor: "pointer",
          }}
        >
          Sign out
        </button>
      </div>
    </nav>
  );
}

export function Shell({
  children,
  maxWidth = "md",
  padding = "md",
  className,
  showNav = true,
  ...props
}: ShellProps) {
  const { user, isLoading } = useAuth();
  const isAdmin = user?.role === "admin";

  return (
    <div {...props}>
      {showNav && !isLoading && (
        <Nav isAdmin={isAdmin} />
      )}
      <div
        className={[
          "shell",
          `shell--max-${maxWidth}`,
          `shell--pad-${padding}`,
          className,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        {children}
      </div>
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
