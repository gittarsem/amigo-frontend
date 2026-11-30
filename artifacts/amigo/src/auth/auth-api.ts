import type {
  AuthResponse,
  LoginRequest,
  SignupRequest,
  UserResponse,
} from "./auth-types";

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:8080"
).replace(/\/$/, "");

async function requestApi<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(
    `${API_BASE_URL}${path}`,
    {
      ...options,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    },
  );

  let data: unknown = null;

  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message =
      typeof data === "object" &&
      data !== null &&
      "message" in data &&
      typeof (
        data as {
          message?: unknown;
        }
      ).message === "string"
        ? (
            data as {
              message: string;
            }
          ).message
        : "Request failed.";

    throw new Error(message);
  }

  return data as T;
}

export function signup(
  request: SignupRequest,
): Promise<AuthResponse> {
  return requestApi<AuthResponse>(
    "/api/auth/signup",
    {
      method: "POST",
      body: JSON.stringify(request),
    },
  );
}

export function login(
  request: LoginRequest,
): Promise<AuthResponse> {
  return requestApi<AuthResponse>(
    "/api/auth/login",
    {
      method: "POST",
      body: JSON.stringify(request),
    },
  );
}

export function refreshSession(): Promise<AuthResponse> {
  return requestApi<AuthResponse>(
    "/api/auth/refresh",
    {
      method: "POST",
    },
  );
}

export function getCurrentUser(): Promise<UserResponse> {
  return requestApi<UserResponse>(
    "/api/auth/me",
    {
      method: "GET",
    },
  );
}

export async function logout(): Promise<void> {
  try {
    await requestApi<void>(
      "/api/auth/logout",
      {
        method: "POST",
      },
    );
  } catch {
    // The local access token is cleared by AuthProvider.
  }
}