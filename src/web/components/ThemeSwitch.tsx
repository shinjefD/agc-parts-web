import { useTheme, type ThemeChoice } from "../theme";
import { Icon, type IconName } from "./Icon";

const OPTIONS: Array<{
  value: ThemeChoice;
  label: string;
  icon: IconName;
}> = [
  { value: "light", label: "Light", icon: "sun" },
  { value: "dark", label: "Dark", icon: "moon" },
  { value: "system", label: "System", icon: "auto" },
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
            className={["theme-btn", active && "is-active"]
              .filter(Boolean)
              .join(" ")}
            aria-pressed={active}
            title={`${option.label} theme`}
            onClick={() => setChoice(option.value)}
          >
            <Icon name={option.icon} size={14} />
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
