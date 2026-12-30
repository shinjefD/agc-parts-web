import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { apiGet, apiPost } from "./api";
import {
  clearAuthUser,
  saveAuthUser,
} from "./sessionStorage";

export type Role = "admin" | "encoder";

export interface AuthUser {
  username: string;
  displayName: string;
  role: Role;
}

interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  login: (username: string, pin: string) => Promise<void>;
  logout: () => Promise<void>;
  isAuthenticated: () => boolean;
  isAdmin: () => boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();

  // Sync client auth state with the server session cookie (source of truth).
  // A valid HttpOnly session restores the user even when sessionStorage is empty
  // (new tab); an expired/revoked cookie clears local state and signs out.
  useEffect(() => {
    let cancelled = false;
    async function bootstrap() {
      try {
        const me = await apiGet<AuthUser>("/api/auth/me", {
          redirectOn401: false,
        });
        if (!cancelled) {
          saveAuthUser(me);
          setUser(me);
        }
      } catch {
        if (!cancelled) {
          clearAuthUser();
          setUser(null);
          if (location.pathname !== "/signin") {
            navigate("/signin", { replace: true });
          }
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    bootstrap();
    return () => {
      cancelled = true;
    };
  }, [navigate, location.pathname]);

  const login = useCallback(
    async (username: string, pin: string) => {
      const res = await apiPost<{ username: string; displayName: string; role: Role }>(
        "/api/auth/login",
        { username, pin },
      );
      const authUser: AuthUser = {
        username: res.username,
        displayName: res.displayName,
        role: res.role as Role,
      };
      saveAuthUser(authUser);
      setUser(authUser);
      navigate(authUser.role === "admin" ? "/" : "/new-sale");
    },
    [navigate, setUser],
  );

  const logout = useCallback(async () => {
    try {
      await apiPost("/api/auth/logout", {});
    } catch {
      // Ignore logout errors; always clear local state.
    }
    clearAuthUser();
    setUser(null);
    navigate("/signin");
  }, [navigate, setUser]);

  const isAuthenticated = useCallback(() => !!user, [user]);
  const isAdmin = useCallback(() => user?.role === "admin", [user]);

  if (isLoading) {
    return null;
  }

  return (
    <AuthContext.Provider value={{ user, isLoading, login, logout, isAuthenticated, isAdmin }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
