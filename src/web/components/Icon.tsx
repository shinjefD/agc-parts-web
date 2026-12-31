import * as React from "react";

export type IconName =
  | "logo"
  | "grid"
  | "sale"
  | "tag"
  | "box"
  | "users"
  | "receipt"
  | "invoice"
  | "sun"
  | "moon"
  | "auto"
  | "logout"
  | "search"
  | "chevron"
  | "calendar"
  | "x"
  | "trash"
  | "alert"
  | "info"
  | "lock"
  | "menu"
  | "up"
  | "down"
  | "card"
  | "plus"
  | "edit"
  | "print"
  | "refresh"
  | "check"
  | "filter"
  | "user";

export interface IconProps extends Omit<React.SVGProps<SVGSVGElement>, "name"> {
  name: IconName;
  size?: number;
}

export function Icon({ name, size = 18, className, ...props }: IconProps) {
  return (
    <svg
      className={["icon", className].filter(Boolean).join(" ")}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <use href={`#i-${name}`} />
    </svg>
  );
}

/**
 * Hidden SVG symbol sheet. Mount once near the app root so every <Icon /> can
 * reference a symbol without shipping per-icon path markup.
 */
export function IconSprite() {
  return (
    <svg className="icon-sprite" aria-hidden="true" focusable="false">
      <symbol id="i-logo" viewBox="0 0 24 24">
        <path d="M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z" />
        <path d="M12 8.4l3.3 1.9v3.4L12 15.6l-3.3-1.9v-3.4z" />
      </symbol>
      <symbol id="i-grid" viewBox="0 0 24 24">
        <rect x="3" y="3" width="7.5" height="7.5" rx="2" />
        <rect x="13.5" y="3" width="7.5" height="7.5" rx="2" />
        <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" />
        <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" />
      </symbol>
      <symbol id="i-sale" viewBox="0 0 24 24">
        <path d="M12 5v14M5 12h14" />
      </symbol>
      <symbol id="i-tag" viewBox="0 0 24 24">
        <path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" />
        <circle cx="7.5" cy="7.5" r="1.2" />
      </symbol>
      <symbol id="i-box" viewBox="0 0 24 24">
        <path d="M21 8l-9-5-9 5v8l9 5 9-5z" />
        <path d="M3.3 8.1L12 13l8.7-4.9M12 13v8.4" />
      </symbol>
      <symbol id="i-users" viewBox="0 0 24 24">
        <path d="M16 20v-1.6a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4V20" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 20v-1.6a4 4 0 0 0-3-3.8M16 3.2a4 4 0 0 1 0 7.6" />
      </symbol>
      <symbol id="i-receipt" viewBox="0 0 24 24">
        <path d="M6 2.5h12v19l-2.2-1.5-1.9 1.5-1.9-1.5-1.9 1.5L8.2 20 6 21.5z" />
        <path d="M9 7h6M9 11h6M9 15h4" />
      </symbol>
      <symbol id="i-invoice" viewBox="0 0 24 24">
        <path d="M14 2.5H6a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8.5z" />
        <path d="M14 2.5v6h6M8.5 13h7M8.5 17h5" />
      </symbol>
      <symbol id="i-sun" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </symbol>
      <symbol id="i-moon" viewBox="0 0 24 24">
        <path d="M20.6 14.2A8.5 8.5 0 0 1 9.8 3.4a8.5 8.5 0 1 0 10.8 10.8z" />
      </symbol>
      <symbol id="i-auto" viewBox="0 0 24 24">
        <rect x="2.5" y="3.5" width="19" height="13" rx="2.5" />
        <path d="M8 20h8M12 16.5V20" />
      </symbol>
      <symbol id="i-logout" viewBox="0 0 24 24">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
      </symbol>
      <symbol id="i-search" viewBox="0 0 24 24">
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-4-4" />
      </symbol>
      <symbol id="i-chevron" viewBox="0 0 24 24">
        <path d="M6 9l6 6 6-6" />
      </symbol>
      <symbol id="i-calendar" viewBox="0 0 24 24">
        <rect x="3" y="4.5" width="18" height="17" rx="3" />
        <path d="M8 2.5v4M16 2.5v4M3 9.5h18" />
      </symbol>
      <symbol id="i-x" viewBox="0 0 24 24">
        <path d="M6 6l12 12M18 6L6 18" />
      </symbol>
      <symbol id="i-trash" viewBox="0 0 24 24">
        <path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6M10 11v6M14 11v6" />
      </symbol>
      <symbol id="i-alert" viewBox="0 0 24 24">
        <path d="M10.3 3.7L2.2 17.5a2 2 0 0 0 1.7 3h16.2a2 2 0 0 0 1.7-3L13.7 3.7a2 2 0 0 0-3.4 0z" />
        <path d="M12 9v4.5M12 17.2h.01" />
      </symbol>
      <symbol id="i-info" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="9.5" />
        <path d="M12 11v6M12 7.5h.01" />
      </symbol>
      <symbol id="i-lock" viewBox="0 0 24 24">
        <rect x="4.5" y="10" width="15" height="11" rx="3" />
        <path d="M8 10V7a4 4 0 0 1 8 0v3" />
      </symbol>
      <symbol id="i-menu" viewBox="0 0 24 24">
        <path d="M4 7h16M4 12h16M4 17h16" />
      </symbol>
      <symbol id="i-up" viewBox="0 0 24 24">
        <path d="M12 19V5M6 11l6-6 6 6" />
      </symbol>
      <symbol id="i-down" viewBox="0 0 24 24">
        <path d="M12 5v14M6 13l6 6 6-6" />
      </symbol>
      <symbol id="i-card" viewBox="0 0 24 24">
        <rect x="2.5" y="5" width="19" height="14" rx="3" />
        <path d="M2.5 10h19M6.5 15h4" />
      </symbol>
      <symbol id="i-plus" viewBox="0 0 24 24">
        <path d="M12 5v14M5 12h14" />
      </symbol>
      <symbol id="i-edit" viewBox="0 0 24 24">
        <path d="M4 20h4.2l10.4-10.4a2 2 0 0 0 0-2.8l-1.4-1.4a2 2 0 0 0-2.8 0L4 15.8z" />
        <path d="M13 6l5 5" />
      </symbol>
      <symbol id="i-print" viewBox="0 0 24 24">
        <path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" />
        <rect x="7" y="14" width="10" height="7" rx="1.5" />
      </symbol>
      <symbol id="i-refresh" viewBox="0 0 24 24">
        <path d="M20 5v5h-5M4 19v-5h5" />
        <path d="M6.1 8.2A7.5 7.5 0 0 1 19.6 10M4.4 14A7.5 7.5 0 0 0 17.9 15.8" />
      </symbol>
      <symbol id="i-check" viewBox="0 0 24 24">
        <path d="M5 12.5l4.3 4.3L19 7" />
      </symbol>
      <symbol id="i-filter" viewBox="0 0 24 24">
        <path d="M3 5h18l-7 8v5l-4 2v-7z" />
      </symbol>
      <symbol id="i-user" viewBox="0 0 24 24">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </symbol>
    </svg>
  );
}
