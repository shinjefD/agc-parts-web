import * as React from "react";
import { Icon, type IconName } from "./Icon";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "textarea:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

export interface GlassDialogProps {
  title: string;
  subtitle?: React.ReactNode;
  icon?: IconName;
  tone?: "danger" | "primary" | "info" | "warning" | "success";
  size?: "sm" | "md" | "lg" | "xl";
  onClose: () => void;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  closeLabel?: string;
  dismissible?: boolean;
}

export function GlassDialog({
  title,
  subtitle,
  icon,
  tone = "primary",
  size = "md",
  onClose,
  children,
  footer,
  className,
  bodyClassName,
  closeLabel = "Close dialog",
  dismissible = true,
}: GlassDialogProps) {
  const generatedId = React.useId();
  const titleId = `agc-dialog-title-${generatedId}`;
  const subtitleId = `agc-dialog-sub-${generatedId}`;
  const panelRef = React.useRef<HTMLDivElement>(null);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  React.useEffect(() => {
    const panel = panelRef.current;
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const getFocusable = () =>
      Array.from(
        panel?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? [],
      ).filter((element) => !element.hasAttribute("disabled"));

    const first = getFocusable()[0];
    (first ?? panel)?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const items = getFocusable();
      if (items.length === 0) {
        event.preventDefault();
        panel?.focus();
        return;
      }

      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (active === firstItem || !panel?.contains(active)) {
          event.preventDefault();
          lastItem.focus();
        }
      } else if (active === lastItem || !panel?.contains(active)) {
        event.preventDefault();
        firstItem.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  const handleBackdropMouseDown = (
    event: React.MouseEvent<HTMLDivElement>,
  ) => {
    if (dismissible && event.target === event.currentTarget) {
      onClose();
    }
  };

  return (
    <div className="glass-dialog-overlay" onMouseDown={handleBackdropMouseDown}>
      <div
        ref={panelRef}
        className={[
          "glass-dialog",
          `glass-dialog--size-${size}`,
          `glass-dialog--tone-${tone}`,
          className,
        ]
          .filter(Boolean)
          .join(" ")}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitle ? subtitleId : undefined}
        tabIndex={-1}
      >
        <div className="glass-dialog__head">
          {icon && (
            <span
              className={[
                "glass-dialog__icon",
                `glass-dialog__icon--${tone}`,
              ]
                .filter(Boolean)
                .join(" ")}
            >
              <Icon name={icon} size={21} />
            </span>
          )}
          <div className="glass-dialog__title-wrap">
            <h2 id={titleId} className="glass-dialog__title">
              {title}
            </h2>
            {subtitle && (
              <p id={subtitleId} className="glass-dialog__sub">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            className="icon-btn glass-dialog__close"
            aria-label={closeLabel}
            onClick={onClose}
          >
            <Icon name="x" size={17} />
          </button>
        </div>
        <div
          className={["glass-dialog__body", bodyClassName]
            .filter(Boolean)
            .join(" ")}
        >
          {children}
        </div>
        {footer && <div className="glass-dialog__actions">{footer}</div>}
      </div>
    </div>
  );
}
