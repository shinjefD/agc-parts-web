import * as React from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../auth";
import { ThemeSwitch } from "./ThemeSwitch";
import { Icon, type IconName } from "./Icon";

export interface ShellProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
  maxWidth?: "sm" | "md" | "lg" | "xl" | "none";
  padding?: "none" | "sm" | "md" | "lg";
  className?: string;
  showNav?: boolean;
}

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
}

const WORKSPACE_LINKS: NavItem[] = [
  { to: "/", label: "Dashboard", icon: "grid" },
  { to: "/new-sale", label: "New Sale", icon: "sale" },
  { to: "/pricelist", label: "Pricelist", icon: "tag" },
  { to: "/stocks", label: "Stocks", icon: "box" },
  { to: "/customers", label: "Customers", icon: "users" },
];

const ENCODER_LINKS: NavItem[] = [
  { to: "/new-sale", label: "New Sale", icon: "sale" },
  { to: "/pricelist", label: "Pricelist", icon: "tag" },
  { to: "/stocks", label: "Stocks", icon: "box" },
  { to: "/customers", label: "Customers", icon: "users" },
];

const DOCUMENT_LINKS: NavItem[] = [
  { to: "/receipts", label: "Receipts", icon: "receipt" },
  { to: "/invoices", label: "Invoices", icon: "invoice" },
];

function initialsFor(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "AG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand-mark">
      <Icon name="logo" size={compact ? 18 : 21} />
    </span>
  );
}

function SidebarContent({
  isAdmin,
  onClose,
  onNavigate,
}: {
  isAdmin: boolean;
  onClose?: () => void;
  onNavigate?: () => void;
}) {
  const { user, logout } = useAuth();
  const links = isAdmin ? WORKSPACE_LINKS : ENCODER_LINKS;
  const displayName = user?.displayName || user?.username || "AGC User";
  const roleLabel = user?.role === "admin" ? "Admin" : "Encoder";

  const handleLogout = async () => {
    await logout();
  };

  return (
    <>
      <div className="brand">
        <BrandMark />
        <div className="brand-copy">
          <div className="brand-name">AGC Parts</div>
          <div className="brand-sub">Auto supply - {roleLabel}</div>
        </div>
        {onClose && (
          <button
            type="button"
            className="icon-btn brand-close"
            aria-label="Close menu"
            onClick={onClose}
          >
            <Icon name="x" size={17} />
          </button>
        )}
      </div>

      <nav className="nav" aria-label="Main navigation">
        <div className="nav-label">Workspace</div>
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.to === "/"}
            className={({ isActive }) =>
              ["nav-link", isActive && "is-active"].filter(Boolean).join(" ")
            }
            onClick={onNavigate}
          >
            <Icon name={link.icon} className="nav-icon" />
            <span>{link.label}</span>
          </NavLink>
        ))}
        {isAdmin && (
          <>
            <div className="nav-label">Documents</div>
            {DOCUMENT_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  ["nav-link", isActive && "is-active"]
                    .filter(Boolean)
                    .join(" ")
                }
                onClick={onNavigate}
              >
                <Icon name={link.icon} className="nav-icon" />
                <span>{link.label}</span>
              </NavLink>
            ))}
          </>
        )}
      </nav>

      <div className="sidebar-footer">
        <div className="user-chip">
          <div className="avatar" aria-hidden="true">
            {initialsFor(displayName)}
          </div>
          <div className="user-chip__copy">
            <div className="user-name">{displayName}</div>
            <div className="user-role">{roleLabel}</div>
          </div>
        </div>
        <ThemeSwitch />
        <button type="button" className="signout" onClick={handleLogout}>
          <Icon name="logout" size={15} />
          <span>Sign out</span>
        </button>
      </div>
    </>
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
  const location = useLocation();
  const [isOpen, setIsOpen] = React.useState(false);

  React.useEffect(() => {
    setIsOpen(false);
  }, [location.pathname]);

  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  if (!showNav || isLoading || !user) {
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

  return (
    <div className="app-shell" {...props}>
      <aside className="sidebar glass" aria-label="Sidebar">
        <SidebarContent isAdmin={isAdmin} />
      </aside>

      <header className="mobile-bar glass">
        <div className="brand">
          <BrandMark compact />
          <div className="brand-copy">
            <div className="brand-name">AGC Parts</div>
          </div>
        </div>
        <div className="mobile-bar__actions">
          <button
            type="button"
            className="icon-btn"
            aria-label="Open menu"
            aria-expanded={isOpen}
            aria-controls="mobile-nav-drawer"
            onClick={() => setIsOpen(true)}
          >
            <Icon name="menu" size={18} />
          </button>
        </div>
      </header>

      {isOpen && (
        <div
          id="mobile-nav-drawer"
          className="mobile-drawer is-open"
          onClick={() => setIsOpen(false)}
        >
          <aside
            className="mobile-drawer-panel glass"
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            onClick={(event) => event.stopPropagation()}
          >
            <SidebarContent
              isAdmin={isAdmin}
              onClose={() => setIsOpen(false)}
              onNavigate={() => setIsOpen(false)}
            />
          </aside>
        </div>
      )}

      <main className="content">
        <div
          className={[
            "shell",
            "shell--in-content",
            "page",
            `shell--max-${maxWidth}`,
            `shell--pad-${padding}`,
            className,
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {children}
        </div>
      </main>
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
    <div
      className={["page-header", className].filter(Boolean).join(" ")}
      {...props}
    >
      <div className="page-header__copy">
        <h1 className="page-header__title">{title}</h1>
        {subtitle && <p className="page-header__subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </div>
  );
}
