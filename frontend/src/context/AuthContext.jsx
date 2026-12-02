import { createContext, useCallback, useContext, useEffect, useState } from "react";
import apiClient, { getStoredTokens, setStoredTokens } from "../api/client";

const AuthContext = createContext(null);

export function getDefaultRouteForRole(role) {
  switch (role) {
    case "ADMIN":
      return "/admin";
    case "FACULTY":
      return "/faculty";
    case "STUDENT":
      return "/student";
    default:
      return "/login";
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState({ status: "checking", database: "checking" });
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, variant = "success") => {
    setToast({ id: Date.now(), message, variant });
  }, []);

  const clearToast = useCallback(() => {
    setToast(null);
  }, []);

  const checkHealth = useCallback(async () => {
    try {
      const res = await apiClient.get("/health/");
      setHealth(res.data);
    } catch {
      setHealth({ status: "offline", database: "disconnected" });
    }
  }, []);

  const hydrateSession = useCallback(async () => {
    const tokens = getStoredTokens();
    if (!tokens?.access) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiClient.get("/auth/me/");
      setUser(res.data);
    } catch {
      setStoredTokens(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    hydrateSession();
    checkHealth();

    const handleExpired = () => {
      setUser(null);
      showToast("Your session expired. Please sign in again.", "warning");
    };
    window.addEventListener("campustrack:session-expired", handleExpired);
    return () => {
      window.removeEventListener("campustrack:session-expired", handleExpired);
    };
  }, [hydrateSession, checkHealth, showToast]);

  const login = async (identifier, password) => {
    const res = await apiClient.post("/auth/login/", { identifier, password });
    const { access, refresh, user: loggedInUser } = res.data;
    setStoredTokens({ access, refresh });
    setUser(loggedInUser);
    showToast(`Welcome back, ${loggedInUser.full_name}!`, "success");
    return loggedInUser;
  };

  const refreshUser = useCallback(async () => {
    const res = await apiClient.get("/auth/me/");
    setUser(res.data);
    return res.data;
  }, []);

  const logout = async () => {
    const tokens = getStoredTokens();
    try {
      if (tokens?.refresh) {
        await apiClient.post("/auth/logout/", { refresh: tokens.refresh });
      }
    } catch {
      // Clear local session regardless of server token state
    } finally {
      setStoredTokens(null);
      setUser(null);
      showToast("You have been signed out.", "info");
    }
  };

  const updateProfile = async (payload) => {
    const res = await apiClient.patch("/auth/me/", payload);
    setUser(res.data);
    showToast("Profile updated successfully.", "success");
    return res.data;
  };

  const value = {
    user,
    isAuthenticated: Boolean(user),
    loading,
    health,
    toast,
    showToast,
    clearToast,
    checkHealth,
    login,
    refreshUser,
    logout,
    updateProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
