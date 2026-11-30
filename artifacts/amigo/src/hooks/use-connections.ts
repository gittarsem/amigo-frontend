import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { connectionApi } from "../api/connectionApi";
import { profileApi } from "../api/profileApi";

/* ------------------------------------------------------------------ */
/*  Attendees                                                          */
/* ------------------------------------------------------------------ */

export function useEventAttendees(eventId: string) {
  return useQuery({
    queryKey: ["eventAttendees", eventId],
    queryFn: () => connectionApi.getAttendees(eventId),
    enabled: Boolean(eventId),
  });
}

/* ------------------------------------------------------------------ */
/*  Connection requests                                                */
/* ------------------------------------------------------------------ */

export function useEventRequests(eventId: string) {
  return useQuery({
    queryKey: ["eventRequests", eventId],
    queryFn: () => connectionApi.getRequests(eventId),
    enabled: Boolean(eventId),
  });
}

export function useSendConnectionRequest(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (targetUserId: string) =>
      connectionApi.sendRequest(eventId, targetUserId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["eventRequests", eventId] });
    },
  });
}

export function useRespondToConnectionRequest(eventId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      requestId,
      status,
    }: {
      requestId: string;
      status: "ACCEPTED" | "REJECTED";
    }) => connectionApi.respondToRequest(requestId, status),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["eventRequests", eventId] });
    },
  });
}

/* ------------------------------------------------------------------ */
/*  User profile                                                       */
/* ------------------------------------------------------------------ */

export function usePublicProfile(userId: string | null) {
  return useQuery({
    queryKey: ["publicProfile", userId],
    queryFn: () => profileApi.getPublicProfile(userId!),
    enabled: Boolean(userId),
  });
}

export function usePublicProfileByUsername(username: string | null) {
  return useQuery({
    queryKey: ["publicProfile", "username", username],
    queryFn: () => profileApi.getPublicProfileByUsername(username!),
    enabled: Boolean(username),
  });
}

export function useDiscoverUsers(
  params: {
    page?: number;
    size?: number;
    lat?: number;
    lng?: number;
    search?: string;
    city?: string;
  },
  enabled = true,
) {
  return useQuery({
    queryKey: ["discoverUsers", params],
    queryFn: () => profileApi.discoverUsers(params),
    enabled,
  });
}
