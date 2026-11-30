import api from "./axios";
import type { ProfileResponse, UpdateProfileRequest } from "../types/profile";
import type { UserPublicProfile } from "../types/connections";

function unwrapPublicProfile(payload: unknown): UserPublicProfile {
  if (typeof payload === "object" && payload !== null && !Array.isArray(payload)) {
    const record = payload as Record<string, unknown>;
    for (const key of ["data", "profile", "user"]) {
      const inner = record[key];
      if (typeof inner === "object" && inner !== null && !Array.isArray(inner)) {
        return inner as UserPublicProfile;
      }
    }
  }
  return payload as UserPublicProfile;
}

export interface DiscoverUserDTO {
  id: number | string;
  userName?: string;
  firstName?: string | null;
  lastName?: string | null;
  name?: string | null;
  profileImageUrl?: string | null;
  city?: string | null;
  interests?: string[];
  distance?: string | number | null;
  bio?: string | null;
}

export interface DiscoverUsersResponse {
  users: DiscoverUserDTO[];
  page?: number;
  size?: number;
  totalElements?: number;
  totalPages?: number;
  hasNext?: boolean;
}

export const profileApi = {
  getProfile: async (): Promise<ProfileResponse> => {
    return api.get<ProfileResponse>("/api/profile");
  },

  updateProfile: async (
    data: UpdateProfileRequest
  ): Promise<ProfileResponse> => {
    return api.put<ProfileResponse>("/api/profile", data);
  },

  /** Get another user's public profile by user ID */
  getPublicProfile: async (userId: string): Promise<UserPublicProfile> => {
    const payload = await api.get<unknown>(
      `/api/users/${encodeURIComponent(userId)}/profile`,
    );
    return unwrapPublicProfile(payload);
  },

  /** Get another user's public profile by username */
  getPublicProfileByUsername: async (
    username: string,
  ): Promise<UserPublicProfile> => {
    const payload = await api.get<unknown>(
      `/api/users/${encodeURIComponent(username)}/profile`,
    );
    return unwrapPublicProfile(payload);
  },

  /** Discover nearby eligible users */
  discoverUsers: async (params: {
    page?: number;
    size?: number;
    lat?: number;
    lng?: number;
    search?: string;
    city?: string;
  }): Promise<DiscoverUsersResponse> => {
    const query = new URLSearchParams();
    query.set("page", String(params.page ?? 0));
    query.set("size", String(params.size ?? 6));
    if (typeof params.lat === "number" && Number.isFinite(params.lat)) {
      query.set("lat", String(params.lat));
    }
    if (typeof params.lng === "number" && Number.isFinite(params.lng)) {
      query.set("lng", String(params.lng));
    }
    if (params.search?.trim()) {
      query.set("search", params.search.trim());
    }
    if (params.city?.trim()) {
      query.set("city", params.city.trim());
    }
    const payload = await api.get<unknown>(`/api/users/discover?${query.toString()}`);
    if (Array.isArray(payload)) {
      return { users: payload as DiscoverUserDTO[] };
    }
    if (typeof payload === "object" && payload !== null) {
      const rec = payload as Record<string, unknown>;
      const rawUsers = Array.isArray(rec.users)
        ? rec.users
        : Array.isArray(rec.content)
          ? rec.content
          : [];
      const users: DiscoverUserDTO[] = rawUsers
        .filter((u): u is Record<string, unknown> => typeof u === "object" && u !== null)
        .map((u) => ({
          id: (u.id ?? u.userId ?? "") as number | string,
          userName:
            (typeof u.userName === "string" && u.userName) ||
            (typeof u.username === "string" && u.username) ||
            undefined,
          firstName: typeof u.firstName === "string" ? u.firstName : null,
          lastName: typeof u.lastName === "string" ? u.lastName : null,
          name: typeof u.name === "string" ? u.name : null,
          profileImageUrl:
            (typeof u.profileImageUrl === "string" && u.profileImageUrl) ||
            (typeof u.profilePhoto === "string" && u.profilePhoto) ||
            (typeof u.profileImage === "string" && u.profileImage) ||
            (typeof u.avatarUrl === "string" && u.avatarUrl) ||
            null,
          city: typeof u.city === "string" ? u.city : null,
          interests: Array.isArray(u.interests)
            ? u.interests.filter((i): i is string => typeof i === "string")
            : [],
          distance:
            typeof u.distance === "number" || typeof u.distance === "string"
              ? u.distance
              : null,
          bio: typeof u.bio === "string" ? u.bio : null,
        }));
      return {
        users,
        page: typeof rec.page === "number" ? rec.page : undefined,
        size: typeof rec.size === "number" ? rec.size : undefined,
        totalElements: typeof rec.totalElements === "number" ? rec.totalElements : undefined,
        totalPages: typeof rec.totalPages === "number" ? rec.totalPages : undefined,
        hasNext: typeof rec.hasNext === "boolean" ? rec.hasNext : undefined,
      };
    }
    return { users: [] };
  },
};