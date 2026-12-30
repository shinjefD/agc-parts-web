const SESSION_KEY = "agc_auth_user";

export function saveAuthUser(user: {
  username: string;
  displayName: string;
  role: string;
}): void {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
  } catch {
    // sessionStorage may be unavailable in some environments.
  }
}

export function clearAuthUser(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

export function getAuthUser(): {
  username: string;
  displayName: string;
  role: "admin" | "encoder";
} | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      username: string;
      displayName: string;
      role: string;
    };
    return {
      username: parsed.username,
      displayName: parsed.displayName,
      role: parsed.role as "admin" | "encoder",
    };
  } catch {
    return null;
  }
}
