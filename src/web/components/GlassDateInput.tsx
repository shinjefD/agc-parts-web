import { GlassInput, type GlassInputProps } from "./GlassInput";

export type GlassDateInputProps = Omit<
  GlassInputProps,
  "type" | "startIcon"
>;

export function GlassDateInput(props: GlassDateInputProps) {
  return <GlassInput type="date" startIcon="calendar" {...props} />;
}
