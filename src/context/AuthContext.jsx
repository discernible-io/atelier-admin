import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  fetchSession,
  loginWithPassword,
  logout as apiLogout,
} from "../api/auth";
import { getBasicAuth } from "../api/client";
import { logError } from "../utils/log";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const hydrate = useCallback(async () => {
    if (!getBasicAuth()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const session = await fetchSession();
      setUser(session);
      setError("");
    } catch (err) {
      logError("Failed to hydrate atelier admin session", { message: err.message });
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const login = useCallback(async (credentials) => {
    setError("");
    const session = await loginWithPassword(credentials);
    setUser(session);
    return session;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiLogout();
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, error, setError, login, logout, hydrate }),
    [user, loading, error, login, logout, hydrate]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
