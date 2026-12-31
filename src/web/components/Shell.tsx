import * as React from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../auth";
import { ThemeSwitch } from "./ThemeSwitch";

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
  const [isOpen, setIsOpen] = React.useState(false);

  const handleLogout = async () => {
    await logout();
  };

  return (
    <nav className="shell-nav">
      <div className="shell-nav__bar">
        <span className="shell-nav__brand">AGC Parts</span>
        <div className="shell-nav__links">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === "/"}
              className={({ isActive }) =>
                isActive
                  ? "shell-nav__link shell-nav__link--active"
                  : "shell-nav__link"
              }
            >
              {link.label}
            </NavLink>
          ))}
        </div>
        <ThemeSwitch className="shell-nav__theme" />
        <button
          type="button"
          onClick={handleLogout}
          className="shell-nav__logout"
        >
          Sign out
        </button>
        <button
          type="button"
          className="shell-nav__menu-toggle"
          aria-label="Toggle menu"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
        >
          <span className="shell-nav__menu-icon" />
        </button>
      </div>
      {isOpen && (
        <div className="shell-nav__drawer" onClick={() => setIsOpen(false)}>
          <div className="shell-nav__drawer-panel" onClick={(e) => e.stopPropagation()}>
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === "/"}
                className={({ isActive }) =>
                  isActive
                    ? "shell-nav__drawer-link shell-nav__drawer-link--active"
                    : "shell-nav__drawer-link"
                }
                onClick={() => setIsOpen(false)}
              >
                {link.label}
              </NavLink>
            ))}
            <ThemeSwitch />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleLogout();
              }}
              className="shell-nav__drawer-logout"
            >
              Sign out
            </button>
          </div>
        </div>
      )}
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
