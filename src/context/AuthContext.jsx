import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Api } from "../lib/api";
import { supabase } from "../lib/supabase";

const AuthContext = createContext(null);

const BOOT_TIMEOUT_MS = 4000;
const CACHE_KEY = "svce_pride_employee";

function readCachedEmployee(userId) {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.userId === userId ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedEmployee(profile) {
  try {
    if (profile) sessionStorage.setItem(CACHE_KEY, JSON.stringify(profile));
    else sessionStorage.removeItem(CACHE_KEY);
  } catch {
    /* ignore */
  }
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((resolve) => window.setTimeout(() => resolve(undefined), ms))
  ]);
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [employee, setEmployee] = useState(null);
  const [booting, setBooting] = useState(true);
  const [error, setError] = useState("");

  const applySession = useCallback(async (nextSession) => {
    setSession(nextSession);
    if (!nextSession) {
      setEmployee(null);
      writeCachedEmployee(null);
      return;
    }
    const cached = readCachedEmployee(nextSession.user.id);
    if (cached) {
      setEmployee(cached);
      setBooting(false);
    }
    try {
      const profile = await Api.getEmployee(nextSession.user.id);
      setEmployee(profile);
      writeCachedEmployee(profile);
      setError("");
    } catch (err) {
      if (!cached) setEmployee(null);
      setError(err.message || "Unable to load staff profile.");
    }
  }, []);

  useEffect(() => {
    let active = true;

    // Boot straight from the locally stored session: no waiting on auth events or timers.
    (async () => {
      try {
        const result = await withTimeout(supabase.auth.getSession(), BOOT_TIMEOUT_MS);
        const initial = result?.data?.session ?? null;
        if (active) await withTimeout(applySession(initial), BOOT_TIMEOUT_MS);
      } catch {
        if (active) {
          setSession(null);
          setEmployee(null);
        }
      } finally {
        if (active) setBooting(false);
      }
    })();

    // Later changes (sign-in elsewhere, sign-out, expiry). Never call supabase inside this
    // callback synchronously: defer, otherwise auth can deadlock.
    const { data } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active || event === "INITIAL_SESSION") return;
      if (event === "TOKEN_REFRESHED") {
        setSession(nextSession);
        return;
      }
      window.setTimeout(() => {
        if (active) void applySession(nextSession);
      }, 0);
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [applySession]);

  const login = useCallback(async (staffId, password) => {
    setError("");
    const { session: nextSession, employee: profile } = await Api.login(staffId, password);
    setSession(nextSession);
    setEmployee(profile);
    writeCachedEmployee(profile);
    return profile;
  }, []);

  const logout = useCallback(async () => {
    setError("");
    writeCachedEmployee(null);
    try {
      await Api.logout();
    } catch {
      // Even if the server can't be reached, end the session on this device.
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch {
        /* ignore */
      }
    }
    setSession(null);
    setEmployee(null);
  }, []);

  const value = useMemo(
    () => ({
      session,
      employee,
      booting,
      error,
      isAuthenticated: Boolean(session && employee),
      login,
      logout
    }),
    [session, employee, booting, error, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
