import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

let loaded = false;

/**
 * Load gitignored local development values from .dev.vars.
 * Real environment variables win over file values.
 */
export function loadDevVars(): void {
  if (loaded) return;
  loaded = true;

  const file = resolve(process.cwd(), ".dev.vars");
  if (!existsSync(file)) return;

  for (const rawLine of readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const withoutExport = line.startsWith("export ") ? line.slice(7).trim() : line;
    const equals = withoutExport.indexOf("=");
    if (equals <= 0) continue;

    const key = withoutExport.slice(0, equals).trim();
    let value = withoutExport.slice(equals + 1).trim();
    if (
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

export function requireEnv(name: string): string {
  loadDevVars();
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}. Set it in the environment or .dev.vars.`);
  return value;
}

export function optionalEnv(name: string): string | undefined {
  loadDevVars();
  return process.env[name] || undefined;
}
