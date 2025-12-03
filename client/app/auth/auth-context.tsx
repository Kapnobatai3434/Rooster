import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { apiFetch, ApiError, type ApiRequestOptions } from "../lib/api-client";

export type UserRole = "ADMIN" | "TEACHER" | "STUDENT";

export type AuthUser = {
  id: number;
  email: string;
  role: UserRole;
  studentId: number | null;
  teacherId: number | null;
};

const ACCESS_TOKEN_KEY = "auth.accessToken";
const REFRESH_TOKEN_KEY = "auth.refreshToken";
const USER_KEY = "auth.user";

type AuthState = {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  loading: boolean;
};

type AuthContextValue = AuthState & {
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => void;
  authedFetch: <T>(path: string, options?: Omit<ApiRequestOptions, "token">) => Promise<T>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function safeParseUser(value: string | null): AuthUser | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as AuthUser;
  } catch {
    return null;
  }
}

function getInitialState(): AuthState {
  // Avoid touching localStorage during SSR
  if (typeof window === "undefined") {
    return { user: null, accessToken: null, refreshToken: null, loading: true };
  }

  const accessToken = window.localStorage.getItem(ACCESS_TOKEN_KEY);
  const refreshToken = window.localStorage.getItem(REFRESH_TOKEN_KEY);
  const user = safeParseUser(window.localStorage.getItem(USER_KEY));

  return {
    user,
    accessToken,
    refreshToken,
    loading: !!accessToken && !user,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>(() => getInitialState());

  async function refreshTokensWithServer() {
    if (!state.refreshToken) {
      throw new Error("No refresh token available");
    }

    const tokens = await apiFetch<{
      access_token: string;
      refresh_token: string;
    }>("/auth/refresh", {
      method: "POST",
      body: { refresh_token: state.refreshToken },
    });

    const accessToken = tokens.access_token;
    const refreshToken = tokens.refresh_token;

    if (typeof window !== "undefined") {
      window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
      window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    }

    setState((prev) => ({
      ...prev,
      accessToken,
      refreshToken,
    }));

    return { accessToken, refreshToken } as const;
  }

  async function authedFetch<T>(
    path: string,
    options: Omit<ApiRequestOptions, "token"> = {},
  ): Promise<T> {
    const tryFetch = async (token: string | null) =>
      apiFetch<T>(path, {
        ...options,
        token,
      });

    try {
      return await tryFetch(state.accessToken);
    } catch (err) {
      if (
        err instanceof ApiError &&
        (err.status === 401 || err.status === 403) &&
        state.refreshToken
      ) {
        // Try to refresh tokens once and retry
        const { accessToken } = await refreshTokensWithServer();
        return await tryFetch(accessToken);
      }
      throw err;
    }
  }

  // Hydrate user from /auth/me if we have a token but no user yet
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!state.accessToken || state.user || !state.loading) return;

    let cancelled = false;

    (async () => {
      try {
        const me = await authedFetch<AuthUser>("/auth/me");
        if (cancelled) return;
        window.localStorage.setItem(USER_KEY, JSON.stringify(me));
        setState((prev) => ({ ...prev, user: me, loading: false }));
      } catch {
        if (cancelled) return;
        // Token might be invalid/expired even after refresh; clear it out.
        window.localStorage.removeItem(ACCESS_TOKEN_KEY);
        window.localStorage.removeItem(REFRESH_TOKEN_KEY);
        window.localStorage.removeItem(USER_KEY);
        setState({ user: null, accessToken: null, refreshToken: null, loading: false });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [state.accessToken, state.user, state.loading]);

  const login = useCallback(
    async (email: string, password: string): Promise<AuthUser> => {
      const tokens = await apiFetch<{
        access_token: string;
        refresh_token: string;
      }>("/auth/login", {
        method: "POST",
        body: { email, password },
      });

      const accessToken = tokens.access_token;
      const refreshToken = tokens.refresh_token;

      if (typeof window !== "undefined") {
        window.localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
        window.localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
      }

      const me = await apiFetch<AuthUser>("/auth/me", { token: accessToken });

      if (typeof window !== "undefined") {
        window.localStorage.setItem(USER_KEY, JSON.stringify(me));
      }

      setState({ user: me, accessToken, refreshToken, loading: false });
      // After a successful login, any stale queries for the previous user
      // are no longer relevant. Clear the cache so data refetches under
      // the new identity.
      queryClient.clear();

      // Redirect based on role
      if (me.role === "ADMIN") {
        navigate("/admin/schedules");
      } else if (me.role === "STUDENT") {
        navigate("/student/courses");
      } else {
        navigate("/");
      }

      return me;
    },
    [navigate],
  );

  const logout = useCallback(() => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(ACCESS_TOKEN_KEY);
      window.localStorage.removeItem(REFRESH_TOKEN_KEY);
      window.localStorage.removeItem(USER_KEY);
    }

    setState({
      user: null,
      accessToken: null,
      refreshToken: null,
      loading: false,
    });

    // Clear all React Query cache when the user logs out so that
    // user-specific data is not shown to the next user.
    queryClient.clear();

    navigate("/login");
  }, [navigate, queryClient]);

  const value: AuthContextValue = useMemo(
    () => ({
      ...state,
      login,
      logout,
      authedFetch,
    }),
    [state, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) {
      navigate("/login");
    }
  }, [loading, user, navigate]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center text-sm text-gray-600 dark:text-gray-300">
        Loading...
      </div>
    );
  }

  if (!user) return null;

  return <>{children}</>;
}

export function RequireRole({
  roles,
  children,
}: {
  roles: UserRole[];
  children: ReactNode;
}) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && user && !roles.includes(user.role)) {
      navigate("/");
    }
  }, [loading, user, roles, navigate]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center text-sm text-gray-600 dark:text-gray-300">
        Loading...
      </div>
    );
  }

  if (!user || !roles.includes(user.role)) return null;

  return <>{children}</>;
}
