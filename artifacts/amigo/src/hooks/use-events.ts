import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { ApiError, customFetch } from "@workspace/api-client-react";
import { toast } from "sonner";
import {
  eventApi,
  type EventFilterParams,
  type EventRequestDTO,
  type EventResponse,
} from "../api/eventApi";

export type BuddyRecommendationItem = {
  rank: number;
  userId: number | string;
  userName: string;
  firstName?: string | null;
  score: number | null;
  distance: string | null;
  sharedInterests: string[];
};

export type BuddyRecommendationsPayload = {
  eventId: number;
  buddies: BuddyRecommendationItem[];
};

export const eventQueryKeys = {
  all: ["events"] as const,
  discover: (params: EventFilterParams) => ["events", "discover", params] as const,
  detail: (eventId: string | number) => ["/api/events", String(eventId)] as const,
  myEvents: ["events", "my-events"] as const,
  createdByMe: ["events", "created-by-me"] as const,
  requests: (eventId: string | number) =>
    ["events", String(eventId), "requests"] as const,
  participants: (eventId: string | number) =>
    ["events", String(eventId), "participants"] as const,
  recommendations: (eventId: string | number) =>
    ["events", String(eventId), "buddy-recommendations"] as const,
};

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function useDiscoverEvents(params: EventFilterParams) {
  return useQuery({
    queryKey: eventQueryKeys.discover(params),
    queryFn: () => eventApi.discoverEvents(params),
  });
}

export function useMyEvents(enabled = true) {
  return useQuery({
    queryKey: eventQueryKeys.myEvents,
    queryFn: () => eventApi.getMyEvents(),
    enabled,
  });
}

export function useCreatedByMeEvents(enabled = true) {
  return useQuery({
    queryKey: eventQueryKeys.createdByMe,
    queryFn: () => eventApi.getCreatedByMe(),
    enabled,
  });
}

export function useEventJoinRequests(
  eventId: string | number,
  enabled = true,
) {
  return useQuery({
    queryKey: eventQueryKeys.requests(eventId),
    queryFn: () => eventApi.getEventRequests(eventId),
    enabled: Boolean(eventId) && enabled,
  });
}

export function useEventParticipants(
  eventId: string | number,
  enabled = true,
) {
  return useQuery({
    queryKey: eventQueryKeys.participants(eventId),
    queryFn: () => eventApi.getEventParticipants(eventId),
    enabled: Boolean(eventId) && enabled,
    placeholderData: keepPreviousData,
  });
}

/**
 * Fetches personalized compatibility ranking from POST /api/recommendations/buddies.
 * Only enabled when the user explicitly selects "Highest Taste Match".
 * Does NOT expose internal weights or private taste-profile data.
 */
export function useEventBuddyRecommendations(
  eventId: string | number,
  enabled: boolean,
) {
  const numericEventId = Number(eventId);
  return useQuery({
    queryKey: eventQueryKeys.recommendations(eventId),
    enabled:
      enabled && Number.isSafeInteger(numericEventId) && numericEventId > 0,
    staleTime: 5 * 60 * 1000,
    retry: false,
    queryFn: async (): Promise<BuddyRecommendationsPayload> => {
      const response = await customFetch<{
        eventId: number;
        buddies?: BuddyRecommendationItem[];
      }>("/api/recommendations/buddies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: numericEventId }),
      });

      return {
        eventId: response.eventId ?? numericEventId,
        buddies: Array.isArray(response.buddies) ? response.buddies : [],
      };
    },
  });
}

export function useDeleteEventMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (eventId: string | number) => eventApi.deleteEvent(eventId),
    onSuccess: () => {
      toast.success("Event deleted.");
      void qc.invalidateQueries({ queryKey: eventQueryKeys.all });
      void qc.invalidateQueries({ queryKey: ["approved-events"] });
      void qc.invalidateQueries({ queryKey: ["home-approved-events"] });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not delete this event."));
    },
  });
}

export function useUpdateEventMutation(eventId: string | number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: EventRequestDTO) => eventApi.updateEvent(eventId, data),
    onSuccess: () => {
      toast.success("Event updated.");
      void qc.invalidateQueries({ queryKey: eventQueryKeys.detail(eventId) });
      void qc.invalidateQueries({ queryKey: eventQueryKeys.all });
      void qc.invalidateQueries({ queryKey: ["approved-events"] });
      void qc.invalidateQueries({ queryKey: ["home-approved-events"] });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not update this event."));
    },
  });
}

export function useJoinEventMutation(eventId: string | number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => eventApi.joinEvent(eventId),
    onSuccess: (data) => {
      toast.success("You're marked as Going!");
      qc.setQueryData<EventResponse | undefined>(
        eventQueryKeys.detail(eventId),
        (prev) => {
          if (!prev) return prev;
          const wasGoing =
            prev.participationStatus === "GOING" ||
            prev.participationStatus === "ACCEPTED";
          const currentCount = prev.participantCount ?? prev.attendeeCount ?? 0;
          const nextCount =
            typeof data?.participantCount === "number"
              ? data.participantCount
              : typeof data?.attendeeCount === "number"
                ? data.attendeeCount
                : wasGoing
                  ? currentCount
                  : currentCount + 1;
          return {
            ...prev,
            participationStatus: data?.status ?? "GOING",
            participantCount: nextCount,
            attendeeCount: nextCount,
          };
        },
      );
      void qc.invalidateQueries({ queryKey: eventQueryKeys.detail(eventId) });
      void qc.invalidateQueries({ queryKey: eventQueryKeys.participants(eventId) });
      void qc.invalidateQueries({ queryKey: eventQueryKeys.myEvents });
      void qc.invalidateQueries({ queryKey: eventQueryKeys.all });
      void qc.invalidateQueries({ queryKey: ["public-profile-events"] });
      void qc.invalidateQueries({ queryKey: ["approved-events"] });
      void qc.invalidateQueries({ queryKey: ["home-approved-events"] });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        toast.info("You've already joined or requested this event. Refreshing status…");
        void qc.invalidateQueries({ queryKey: eventQueryKeys.detail(eventId) });
        void qc.invalidateQueries({ queryKey: eventQueryKeys.participants(eventId) });
        void qc.invalidateQueries({ queryKey: eventQueryKeys.myEvents });
        void qc.invalidateQueries({ queryKey: eventQueryKeys.all });
        return;
      }
      toast.error(getErrorMessage(error, "Could not join this event."));
    },
  });
}

export function useLeaveEventMutation(eventId: string | number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => eventApi.leaveEvent(eventId),
    onSuccess: (data) => {
      toast.success("Updated your event participation.");
      qc.setQueryData<EventResponse | undefined>(
        eventQueryKeys.detail(eventId),
        (prev) => {
          if (!prev) return prev;
          const wasGoing =
            prev.participationStatus === "GOING" ||
            prev.participationStatus === "ACCEPTED";
          const currentCount = prev.participantCount ?? prev.attendeeCount ?? 0;
          const nextCount =
            typeof data?.participantCount === "number"
              ? data.participantCount
              : typeof data?.attendeeCount === "number"
                ? data.attendeeCount
                : wasGoing
                  ? Math.max(0, currentCount - 1)
                  : currentCount;
          return {
            ...prev,
            participationStatus: data?.status ?? "NONE",
            participantCount: nextCount,
            attendeeCount: nextCount,
          };
        },
      );
      void qc.invalidateQueries({ queryKey: eventQueryKeys.detail(eventId) });
      void qc.invalidateQueries({ queryKey: eventQueryKeys.participants(eventId) });
      void qc.invalidateQueries({ queryKey: eventQueryKeys.myEvents });
      void qc.invalidateQueries({ queryKey: eventQueryKeys.all });
      void qc.invalidateQueries({ queryKey: ["public-profile-events"] });
      void qc.invalidateQueries({ queryKey: ["approved-events"] });
      void qc.invalidateQueries({ queryKey: ["home-approved-events"] });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not update participation."));
    },
  });
}

export function useSendJoinRequestMutation(eventId: string | number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (message?: string) =>
      eventApi.sendJoinRequest(eventId, message),
    onSuccess: () => {
      toast.success("Join request sent!");
      void qc.invalidateQueries({ queryKey: eventQueryKeys.detail(eventId) });
      void qc.invalidateQueries({ queryKey: eventQueryKeys.all });
      void qc.invalidateQueries({ queryKey: ["public-profile-events"] });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        toast.info("Your join request is already recorded. Refreshing status…");
        void qc.invalidateQueries({ queryKey: eventQueryKeys.detail(eventId) });
        void qc.invalidateQueries({ queryKey: eventQueryKeys.all });
        return;
      }
      toast.error(getErrorMessage(error, "Could not send join request."));
    },
  });
}

export function useAcceptJoinRequestMutation(eventId: string | number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string | number) =>
      eventApi.acceptJoinRequest(eventId, requestId),
    onSuccess: () => {
      toast.success("Request accepted.");
      void qc.invalidateQueries({ queryKey: eventQueryKeys.requests(eventId) });
      void qc.invalidateQueries({ queryKey: eventQueryKeys.participants(eventId) });
      void qc.invalidateQueries({ queryKey: eventQueryKeys.detail(eventId) });
      void qc.invalidateQueries({ queryKey: eventQueryKeys.all });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not accept request."));
    },
  });
}

export function useRejectJoinRequestMutation(eventId: string | number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (requestId: string | number) =>
      eventApi.rejectJoinRequest(eventId, requestId),
    onSuccess: () => {
      toast.success("Request rejected.");
      void qc.invalidateQueries({ queryKey: eventQueryKeys.requests(eventId) });
      void qc.invalidateQueries({ queryKey: eventQueryKeys.participants(eventId) });
      void qc.invalidateQueries({ queryKey: eventQueryKeys.detail(eventId) });
      void qc.invalidateQueries({ queryKey: eventQueryKeys.all });
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Could not reject request."));
    },
  });
}
