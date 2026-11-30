import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  getCurrentUser,
  login as loginApi,
  logout as logoutApi,
  refreshSession,
  signup as signupApi,
} from "./auth-api";

import {
  clearAccessToken,
  getAccessToken,
  setAccessToken,
} from "./auth-storage";
import { profileApi } from "../api/profileApi";

import {
  setBaseUrl,
  setAuthRefreshHandler,
  setAuthTokenGetter,
} from "@workspace/api-client-react";

import type {
  AuthResponse,
  LoginRequest,
  SignupRequest,
  UserResponse,
} from "./auth-types";

type AuthContextValue = {
  user: UserResponse | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  updateUser: (update: Partial<UserResponse>) => void;
  login: (
    request: LoginRequest,
  ) => Promise<AuthResponse>;
  signup: (
    request: SignupRequest,
  ) => Promise<AuthResponse>;
  logout: () => Promise<void>;
};

const AuthContext =
  createContext<AuthContextValue | null>(
    null,
  );

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

setBaseUrl(API_BASE_URL);

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [user, setUser] =
    useState<UserResponse | null>(null);

  const [isLoading, setIsLoading] =
    useState(true);

  const handleRefresh =
    useCallback(async (): Promise<
      string | null
    > => {
      try {
        const response =
          await refreshSession();

        if (!response?.accessToken) {
          clearAccessToken();
          setUser(null);

          return null;
        }

        setAccessToken(
          response.accessToken,
        );

        if (response.userResponse) {
          setUser(response.userResponse);
        }

        return response.accessToken;
      } catch {
        clearAccessToken();
        setUser(null);

        return null;
      }
    }, []);

    useEffect(() => {
      setAuthTokenGetter(
        () => getAccessToken(),
      );

    setAuthRefreshHandler(
      handleRefresh,
    );

    return () => {
      setAuthTokenGetter(null);
      setAuthRefreshHandler(null);
    };
  }, [handleRefresh]);

  const enrichUserWithProfileImage = useCallback(
    async (baseUser: UserResponse): Promise<UserResponse> => {
      if (baseUser.profileImageUrl) {
        return baseUser;
      }

      try {
        const profile = await profileApi.getProfile();
        if (profile.profileImageUrl) {
          return {
            ...baseUser,
            profileImageUrl: profile.profileImageUrl,
          };
        }
      } catch {
        // Profile may not exist yet or fetch failed; keep baseUser
      }

      return baseUser;
    },
    [],
  );

  useEffect(() => {
    let mounted = true;

    async function restoreSession() {
      try {
        const token =
          getAccessToken();

        if (token) {
          try {
            const currentUser =
              await getCurrentUser();
            const enrichedUser =
              await enrichUserWithProfileImage(currentUser);

            if (mounted) {
              setUser(enrichedUser);
            }

            return;
          } catch {
            // The access token may have expired.
          }
        }

        const response =
          await refreshSession();

        if (!response?.accessToken) {
          clearAccessToken();

          if (mounted) {
            setUser(null);
          }

          return;
        }

        setAccessToken(
          response.accessToken,
        );

        if (
          mounted &&
          response.userResponse
        ) {
          const enrichedUser =
            await enrichUserWithProfileImage(response.userResponse);
          if (mounted) {
            setUser(enrichedUser);
          }
        }
      } catch {
        clearAccessToken();

        if (mounted) {
          setUser(null);
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    }

    void restoreSession();

    return () => {
      mounted = false;
    };
  }, [enrichUserWithProfileImage]);

  const login = useCallback(
    async (
      request: LoginRequest,
    ): Promise<AuthResponse> => {
      const response =
        await loginApi(request);

      setAccessToken(
        response.accessToken,
      );

      const enrichedUser =
        await enrichUserWithProfileImage(response.userResponse);
      setUser(enrichedUser);

      return {
        ...response,
        userResponse: enrichedUser,
      };
    },
    [enrichUserWithProfileImage],
  );

  const signup = useCallback(
    async (
      request: SignupRequest,
    ): Promise<AuthResponse> => {
      const response =
        await signupApi(request);

      setAccessToken(
        response.accessToken,
      );

      setUser(response.userResponse);

      return response;
    },
    [],
  );

  const logout = useCallback(
    async (): Promise<void> => {
      try {
        await logoutApi();
      } finally {
        clearAccessToken();
        setUser(null);
      }
    },
    [],
  );

  const updateUser = useCallback(
    (update: Partial<UserResponse>) => {
      setUser((current) => current ? { ...current, ...update } : current);
    },
    [],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      updateUser,
      login,
      signup,
      logout,
    }),
    [
      user,
      isLoading,
      updateUser,
      login,
      signup,
      logout,
    ],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context =
    useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider",
    );
  }

  return context;
}