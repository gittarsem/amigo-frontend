import { customFetch } from "@workspace/api-client-react";
import api from "./axios";

export interface TravelMemory {
  id: string | number;
  imageUrl: string;
  caption?: string | null;
  location?: string | null;
  eventName?: string | null;
  eventDate?: string | null;
  createdAt?: string | null;
  userId?: string | number;
  userName?: string | null;
}

export interface UpdateTravelMemoryRequest {
  caption?: string;
  location?: string;
  eventName?: string;
  eventDate?: string | null;
}

function unwrapMemoriesList(payload: unknown): TravelMemory[] {
  if (Array.isArray(payload)) {
    return payload as TravelMemory[];
  }
  if (typeof payload === "object" && payload !== null) {
    const record = payload as Record<string, unknown>;
    for (const wrapper of ["data", "result"]) {
      const inner = record[wrapper];
      if (typeof inner === "object" && inner !== null && !Array.isArray(inner)) {
        const innerRecord = inner as Record<string, unknown>;
        for (const key of ["memories", "content", "items", "results", "data"]) {
          if (Array.isArray(innerRecord[key])) {
            return innerRecord[key] as TravelMemory[];
          }
        }
      }
    }
    for (const key of ["memories", "content", "items", "results", "data"]) {
      if (Array.isArray(record[key])) {
        return record[key] as TravelMemory[];
      }
    }
  }
  return [];
}

function unwrapSingleMemory(payload: unknown): TravelMemory {
  if (typeof payload === "object" && payload !== null && !Array.isArray(payload)) {
    const record = payload as Record<string, unknown>;
    for (const key of ["data", "memory", "result"]) {
      const inner = record[key];
      if (typeof inner === "object" && inner !== null && !Array.isArray(inner)) {
        return inner as TravelMemory;
      }
    }
  }
  return payload as TravelMemory;
}

export const memoryApi = {
  getUserMemories: async (usernameOrId: string): Promise<TravelMemory[]> => {
    const payload = await api.get<unknown>(
      `/api/users/${encodeURIComponent(usernameOrId)}/memories`,
    );
    return unwrapMemoriesList(payload);
  },

  uploadMemory: async (formData: FormData): Promise<TravelMemory> => {
    const payload = await customFetch<unknown>("/api/memories", {
      method: "POST",
      body: formData,
    });
    return unwrapSingleMemory(payload);
  },

  updateMemory: async (
    memoryId: string | number,
    data: UpdateTravelMemoryRequest,
  ): Promise<TravelMemory> => {
    const payload = await api.patch<unknown>(
      `/api/memories/${encodeURIComponent(String(memoryId))}`,
      data,
    );
    return unwrapSingleMemory(payload);
  },

  deleteMemory: (memoryId: string | number): Promise<void> =>
    api.delete<void>(`/api/memories/${encodeURIComponent(String(memoryId))}`),
};
