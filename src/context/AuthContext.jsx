import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Api } from "../lib/api";
import { supabase } from "../lib/supabase";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [employee, setEmployee] = useState(null);
  const [booting, setBooting] = useState(true);
  const [error, setError] = useState("");
  const bootedRef = useRef(false);

  const applySession = useCallback(async (nextSession) => {
    setSession(nextSession);
    if (!nextSession) {
      setEmployee(null);
      return;
    }
    try {
      const profile = await Api.getEmployee();
      setEmployee(profile);
      setError("");
    } catch (err) {
      setEmployee(null);
      setError(err.message || "Unable to load staff profile.");
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function completeBoot(nextSession) {
      if (!active || bootedRef.current) {
        if (active) await applySession(nextSession);
        return;
      }
      bootedRef.current = true;
      await applySession(nextSession);
      if (active) setBooting(false);
    }

    const { data } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!active) return;
      if (!bootedRef.current) {
        await completeBoot(nextSession);
        return;
      }
      await applySession(nextSession);
    });

    const fallback = window.setTimeout(() => {
      if (!active || bootedRef.current) return;
      bootedRef.current = true;
      setBooting(false);
    }, 2500);

    return () => {
      active = false;
      window.clearTimeout(fallback);
      data.subscription.unsubscribe();
    };
  }, [applySession]);

  const login = useCallback(async (staffId, password) => {
    setError("");
    await Api.login(staffId, password);
    const profile = await Api.getEmployee();
    setEmployee(profile);
    return profile;
  }, []);

  const logout = useCallback(async () => {
    setError("");
    await Api.logout();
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
