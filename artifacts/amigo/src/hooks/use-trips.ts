import { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  tripApi,
  tripErrorMessage,
  tripErrorStatus,
  type CardActionResponse,
  type CreateTripRequest,
  type OpenDecisionRequest,
  type Trip,
} from "../api/tripApi";
import api from "../api/axios";
import { profileApi } from "../api/profileApi";
import { activeJobs } from "../lib/tripFormat";
import { followTripStream, type TripStreamEvent } from "../lib/tripStream";

export const tripKeys = {
  all: ["trips"] as const,
  mine: ["trips", "mine"] as const,
  detail: (tripId: string) => ["trips", "detail", tripId] as const,
  messages: (tripId: string) => ["trips", "detail", tripId, "messages"] as const,
  reminders: (tripId: string, version: number) =>
    ["trips", "detail", tripId, "reminders", version] as const,
  decisions: (tripId: string) => ["trips", "detail", tripId, "decisions"] as const,
};

const NOT_RETRIED = new Set([400, 403, 404, 409, 413, 422, 429]);

function retryUnlessRefused(failureCount: number, error: unknown) {
  const status = tripErrorStatus(error);
  if (status !== null && NOT_RETRIED.has(status)) return false;
  return failureCount < 2;
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function useMyTrips(enabled = true) {
  return useQuery({
    queryKey: tripKeys.mine,
    queryFn: () => tripApi.getMyTrips(),
    enabled,
    retry: retryUnlessRefused,
  });
}

export function useTrip(tripId: string) {
  return useQuery({
    queryKey: tripKeys.detail(tripId),
    queryFn: () => tripApi.getTrip(tripId),
    enabled: Boolean(tripId),
    retry: retryUnlessRefused,
    refetchOnWindowFocus: true,
    // Fallback for the live stream: check often while the planner works, and now and
    // then on group trips so other members' edits show up.
    refetchInterval: (query) => {
      const trip = query.state.data;
      if (!trip || query.state.error) return false;
      if (activeJobs(trip.pending_jobs).length > 0) return 6_000;
      return trip.members.length > 1 ? 30_000 : false;
    },
  });
}

export function useTripMessages(tripId: string, plannerWorking: boolean) {
  return useQuery({
    queryKey: tripKeys.messages(tripId),
    queryFn: () => tripApi.getMessages(tripId),
    enabled: Boolean(tripId),
    retry: retryUnlessRefused,
    refetchInterval: plannerWorking ? 8_000 : false,
    select: (data) => [...(data?.messages ?? [])].sort((a, b) => a.seq - b.seq),
  });
}

export function useTripReminders(tripId: string, version: number | undefined) {
  return useQuery({
    queryKey: tripKeys.reminders(tripId, version ?? -1),
    queryFn: () => tripApi.getReminders(tripId),
    enabled: Boolean(tripId) && version !== undefined && version > 0,
    retry: retryUnlessRefused,
    staleTime: 60_000,
  });
}

export function useTripDecisionHistory(tripId: string, enabled: boolean) {
  return useQuery({
    queryKey: tripKeys.decisions(tripId),
    queryFn: () => tripApi.listDecisions(tripId),
    enabled: Boolean(tripId) && enabled,
    retry: retryUnlessRefused,
  });
}

export interface MyConnection {
  userId: number;
  name: string;
  userName: string;
  city: string | null;
  profileImageUrl: string | null;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Accepted connections: the only people a trip can include. */
export function useMyConnections(enabled = true) {
  return useQuery({
    queryKey: ["trips", "connections"],
    enabled,
    staleTime: 60_000,
    queryFn: async (): Promise<MyConnection[]> => {
      const rows = await api.get<unknown>("/api/connections");
      if (!Array.isArray(rows)) return [];
      const seen = new Set<number>();
      const connections: MyConnection[] = [];
      for (const row of rows as Record<string, unknown>[]) {
        const userId = Number(row.userId);
        if (!Number.isInteger(userId) || userId <= 0 || seen.has(userId)) continue;
        seen.add(userId);
        const userName = text(row.userName);
        const name = `${text(row.firstName)} ${text(row.lastName)}`.trim() || userName || "Amigo";
        connections.push({
          userId,
          name,
          userName,
          city: text(row.city) || null,
          profileImageUrl: text(row.profileImageUrl) || null,
        });
      }
      return connections.sort((a, b) => a.name.localeCompare(b.name));
    },
  });
}

/** The signed-in user's profile city, used as the default starting city. */
export function useMyProfileCity(enabled = true) {
  return useQuery({
    queryKey: ["trips", "my-profile-city"],
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
    queryFn: async () => {
      try {
        const profile = await profileApi.getProfile();
        return text(profile?.city) || null;
      } catch {
        return null; // No profile yet: the user types a city instead.
      }
    },
  });
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

export function useCreateTrip() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateTripRequest) => tripApi.createTrip(body),
    onSuccess: (response) => {
      qc.setQueryData(tripKeys.detail(response.trip_id), response.trip);
      void qc.invalidateQueries({ queryKey: tripKeys.mine });
    },
  });
}

/**
 * Card actions answer with the new trip, so the cache is replaced directly. A 409 means the
 * trip moved on (another member, or the planner): refetch and let the user look again.
 */
export function useCardAction<TArgs>(
  tripId: string,
  action: (args: TArgs) => Promise<CardActionResponse>,
  successMessage?: string,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: (response) => {
      if (response?.trip) qc.setQueryData(tripKeys.detail(tripId), response.trip);
      void qc.invalidateQueries({ queryKey: tripKeys.decisions(tripId) });
      for (const warning of response?.result?.warnings ?? []) toast.warning(warning);
      if (successMessage) toast.success(successMessage);
    },
    onError: (error) => {
      if (tripErrorStatus(error) === 409) {
        void qc.invalidateQueries({ queryKey: tripKeys.detail(tripId) });
      }
      toast.error(tripErrorMessage(error));
    },
  });
}

export function useTripActions(tripId: string) {
  const qc = useQueryClient();
  const refreshTrip = () => qc.invalidateQueries({ queryKey: tripKeys.detail(tripId) });

  const move = useCardAction(
    tripId,
    (args: { itemId: string; ifVersion: number; slot?: "stay" | "before_show" | "after_show" | "explore"; day?: number; start?: string }) =>
      tripApi.moveItem(tripId, args.itemId, {
        ifVersion: args.ifVersion,
        slot: args.slot,
        day: args.day,
        start: args.start,
      }),
    "Moved.",
  );

  const remove = useCardAction(
    tripId,
    (args: { itemId: string; ifVersion: number }) => tripApi.removeItem(tripId, args.itemId, args.ifVersion),
    "Removed from the plan.",
  );

  const undo = useCardAction(
    tripId,
    (ifVersion: number) => tripApi.undo(tripId, ifVersion),
    "Last change undone.",
  );

  const addMember = useCardAction(
    tripId,
    (args: { userId: number; originCity?: string }) => tripApi.addMember(tripId, args.userId, args.originCity),
    "Added to the trip. The planner is fitting them in.",
  );

  const updateOrigin = useCardAction(
    tripId,
    (originCity: string) => tripApi.updateMyOrigin(tripId, originCity),
    "Starting city updated.",
  );

  const removeMember = useCardAction(
    tripId,
    (memberId: number) => tripApi.removeMember(tripId, memberId),
    "Removed from the trip.",
  );

  const leave = useMutation({
    mutationFn: () => tripApi.leaveTrip(tripId),
    onSuccess: () => {
      // The caller navigates away; removing the trip here would refetch it first (a 403).
      void qc.invalidateQueries({ queryKey: tripKeys.mine });
    },
    onError: (error) => toast.error(tripErrorMessage(error)),
  });

  const voteItem = useMutation({
    mutationFn: (args: { itemId: string; value: 1 | -1 | 0 }) =>
      tripApi.voteItem(tripId, args.itemId, args.value),
    onSuccess: (votes, args) => {
      qc.setQueryData<Trip>(tripKeys.detail(tripId), (current) =>
        current
          ? {
              ...current,
              items: current.items.map((item) =>
                item.item_id === args.itemId ? { ...item, votes } : item,
              ),
            }
          : current,
      );
    },
    onError: (error) => {
      toast.error(tripErrorMessage(error));
      void refreshTrip();
    },
  });

  const openDecision = useMutation({
    mutationFn: (body: OpenDecisionRequest) => tripApi.openDecision(tripId, body),
    onSuccess: () => {
      toast.success("Poll opened. Everyone on the trip can vote for 24 hours.");
      void refreshTrip();
      void qc.invalidateQueries({ queryKey: tripKeys.decisions(tripId) });
    },
    onError: (error) => {
      toast.error(tripErrorMessage(error));
      if (tripErrorStatus(error) === 409) void refreshTrip();
    },
  });

  const voteDecision = useMutation({
    mutationFn: (args: { decisionId: string; option: string }) =>
      tripApi.voteDecision(tripId, args.decisionId, args.option),
    onSuccess: () => {
      void refreshTrip();
      void qc.invalidateQueries({ queryKey: tripKeys.decisions(tripId) });
    },
    onError: (error) => toast.error(tripErrorMessage(error)),
  });

  return { move, remove, undo, addMember, updateOrigin, removeMember, leave, voteItem, openDecision, voteDecision };
}

export function useSendTripMessage(tripId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (text: string) => tripApi.sendMessage(tripId, text),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: tripKeys.messages(tripId) });
      void qc.invalidateQueries({ queryKey: tripKeys.detail(tripId) });
    },
  });
}

export function useTranscribeVoice(tripId: string) {
  return useMutation({
    mutationFn: (args: { audio: Blob; filename: string }) =>
      tripApi.transcribe(tripId, args.audio, args.filename),
  });
}

export function useEraseTripData() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => tripApi.eraseMyTripData(),
    onSuccess: () => {
      qc.removeQueries({ queryKey: tripKeys.all });
      void qc.invalidateQueries({ queryKey: tripKeys.mine });
    },
  });
}

// ---------------------------------------------------------------------------
// Live progress
// ---------------------------------------------------------------------------

export interface ProgressLine {
  key: string;
  kind: "status" | "tool";
  text: string;
}

const MAX_PROGRESS_LINES = 4;

/**
 * Follows the planner's current job over the stream: progress lines, then a refetch of the
 * trip and the chat. One stream per trip screen, and only while there is work, so idle
 * screens hold no connection (the backend allows 2 streams per user).
 */
export function useTripLive(tripId: string, trip: Trip | undefined) {
  const qc = useQueryClient();
  const [requestedJob, setRequestedJob] = useState<string | null>(null);
  const [finishedJobs, setFinishedJobs] = useState<string[]>([]);
  const [progress, setProgress] = useState<ProgressLine[]>([]);
  const [jobError, setJobError] = useState<string | null>(null);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);

  const pending = useMemo(() => activeJobs(trip?.pending_jobs), [trip?.pending_jobs]);

  const jobToFollow = useMemo(() => {
    if (requestedJob && !finishedJobs.includes(requestedJob)) return requestedJob;
    return pending.find((job) => !finishedJobs.includes(job.job_id))?.job_id ?? null;
  }, [requestedJob, pending, finishedJobs]);

  useEffect(() => {
    if (!tripId || !jobToFollow) return undefined;

    const invalidate = (...keys: (readonly unknown[])[]) => {
      for (const queryKey of keys) void qc.invalidateQueries({ queryKey });
    };
    const finish = () => {
      setFinishedJobs((current) => (current.includes(jobToFollow) ? current : [...current, jobToFollow]));
      setRequestedJob((current) => (current === jobToFollow ? null : current));
      setProgress([]);
      invalidate(tripKeys.detail(tripId), tripKeys.messages(tripId));
    };

    const onEvent = (event: TripStreamEvent) => {
      const text = typeof event.data.text === "string" ? event.data.text : "";
      switch (event.event) {
        case "status":
        case "tool":
          if (text) {
            setProgress((current) =>
              [...current, { key: event.id ?? `${Date.now()}`, kind: event.event as "status" | "tool", text }].slice(
                -MAX_PROGRESS_LINES,
              ),
            );
          }
          break;
        case "message":
          invalidate(tripKeys.messages(tripId));
          break;
        case "trip_updated":
        case "votes_updated":
          invalidate(tripKeys.detail(tripId));
          break;
        case "decision_opened":
        case "decision_voted":
        case "decision_resolved":
          invalidate(tripKeys.detail(tripId), tripKeys.decisions(tripId));
          break;
        case "error":
          setJobError(text || "The planner hit a problem with that request. Try sending it again.");
          break;
        case "done":
          if (event.data.job_id === jobToFollow) finish();
          else invalidate(tripKeys.detail(tripId));
          break;
        default:
          break;
      }
    };

    setJobError(null);
    setLiveNotice(null);

    return followTripStream(tripId, {
      untilJob: jobToFollow,
      onEvent,
      onFatal: (message) => {
        // Polling takes over; do not reopen a stream for this job.
        setLiveNotice(message);
        setFinishedJobs((current) => (current.includes(jobToFollow) ? current : [...current, jobToFollow]));
        setRequestedJob((current) => (current === jobToFollow ? null : current));
        invalidate(tripKeys.detail(tripId), tripKeys.messages(tripId));
      },
    });
  }, [tripId, jobToFollow, qc]);

  const follow = useCallback((jobId: string) => {
    setFinishedJobs((current) => current.filter((id) => id !== jobId));
    setRequestedJob(jobId);
  }, []);

  return {
    working: pending.length > 0 || jobToFollow !== null,
    pendingKinds: pending.map((job) => job.kind),
    progress,
    jobError,
    clearJobError: () => setJobError(null),
    liveNotice,
    follow,
  };
}
