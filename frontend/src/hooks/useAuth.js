import { useCallback, useEffect, useState } from "react";
import {
  fetchAuthStatus,
  getGitHubLoginUrl,
  logoutFromGitHub,
} from "../services/api";

function getInitialAuthError() {
  const params = new URLSearchParams(window.location.search);
  const authError = params.get("auth_error");
  return authError ? `GitHub authentication failed (${authError}).` : null;
}

export function useAuth() {
  const [authenticated, setAuthenticated] = useState(false);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(getInitialAuthError);

  const refreshAuthStatus = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAuthStatus();
      setAuthenticated(Boolean(data.authenticated));
      setUser(data.user || null);
    } catch {
      setAuthenticated(false);
      setUser(null);
      setError("Unable to verify GitHub authentication status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams(window.location.search);
    if (params.has("auth_error")) {
      params.delete("auth_error");
      const remaining = params.toString();
      const nextUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ""}`;
      window.history.replaceState({}, "", nextUrl);
    }

    fetchAuthStatus()
      .then((data) => {
        if (!cancelled) {
          setAuthenticated(Boolean(data.authenticated));
          setUser(data.user || null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAuthenticated(false);
          setUser(null);
          setError("Unable to verify GitHub authentication status.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const connectGitHub = useCallback(() => {
    window.location.href = getGitHubLoginUrl();
  }, []);

  const disconnectGitHub = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await logoutFromGitHub();
      setAuthenticated(false);
      setUser(null);
    } catch {
      setError("Failed to disconnect GitHub session.");
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    authenticated,
    user,
    loading,
    error,
    connectGitHub,
    disconnectGitHub,
    refreshAuthStatus,
  };
}
