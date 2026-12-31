import * as React from "react";
import { Icon, type IconName } from "./Icon";

export type ToastTone = "success" | "error" | "info" | "warning";

export interface ToastOptions {
  message: string;
  title?: string;
  tone?: ToastTone;
  duration?: number;
}

interface ToastItem extends Required<Omit<ToastOptions, "title" | "duration">> {
  id: number;
  title?: string;
}

export interface ToastApi {
  show: (options: ToastOptions) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
}

const noop = () => {};
const ToastContext = React.createContext<ToastApi>({
  show: noop,
  success: noop,
  error: noop,
  info: noop,
  warning: noop,
});

export function useToast(): ToastApi {
  return React.useContext(ToastContext);
}

const TONE_ICON: Record<ToastTone, IconName> = {
  success: "check",
  error: "alert",
  info: "info",
  warning: "alert",
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const idRef = React.useRef(0);
  const timersRef = React.useRef(
    new Map<number, ReturnType<typeof setTimeout>>(),
  );

  const dismiss = React.useCallback((id: number) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const show = React.useCallback(
    (options: ToastOptions) => {
      const tone = options.tone ?? "info";
      const id = ++idRef.current;
      const item: ToastItem = {
        id,
        tone,
        message: options.message,
        title: options.title,
      };
      setToasts((prev) => [...prev.slice(-3), item]);
      const duration =
        options.duration ?? (tone === "error" ? 7000 : 5200);
      const timer = setTimeout(() => dismiss(id), duration);
      timersRef.current.set(id, timer);
    },
    [dismiss],
  );

  React.useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const api = React.useMemo<ToastApi>(
    () => ({
      show,
      success: (message, title) => show({ message, title, tone: "success" }),
      error: (message, title) => show({ message, title, tone: "error" }),
      info: (message, title) => show({ message, title, tone: "info" }),
      warning: (message, title) => show({ message, title, tone: "warning" }),
    }),
    [show],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        className="toast-viewport"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`toast toast--${toast.tone}`}
            role={toast.tone === "error" ? "alert" : "status"}
          >
            <span className="toast__icon" aria-hidden="true">
              <Icon name={TONE_ICON[toast.tone]} size={17} />
            </span>
            <div className="toast__copy">
              {toast.title && (
                <div className="toast__title">{toast.title}</div>
              )}
              <div className="toast__message">{toast.message}</div>
            </div>
            <button
              type="button"
              className="toast__close"
              aria-label="Dismiss notification"
              onClick={() => dismiss(toast.id)}
            >
              <Icon name="x" size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
