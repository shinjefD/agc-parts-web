import { useTheme, type ThemeChoice } from "../theme";

const OPTIONS: Array<{ value: ThemeChoice; label: string }> = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

export function ThemeSwitch({ className }: { className?: string }) {
  const { choice, setChoice } = useTheme();

  return (
    <div
      className={["theme-switch", className].filter(Boolean).join(" ")}
      role="group"
      aria-label="Theme"
    >
      {OPTIONS.map((option) => {
        const active = choice === option.value;
        return (
          <button
            key={option.value}
            type="button"
            className={[
              "theme-switch__btn",
              active && "theme-switch__btn--active",
            ]
              .filter(Boolean)
              .join(" ")}
            aria-pressed={active}
            onClick={() => setChoice(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
