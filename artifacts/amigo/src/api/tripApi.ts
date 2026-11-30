import { ApiError, customFetch } from "@workspace/api-client-react";
import { refreshSession } from "../auth/auth-api";
import { setAccessToken } from "../auth/auth-storage";

/*
 * Trip planner API (Spring: /api/trips/*).
 *
 * Request bodies are camelCase. Responses are snake_case because the backend passes the
 * planner's JSON through unchanged. Times inside a trip are India time without a zone
 * ("2026-10-07 19:00"): format them with lib/tripFormat, never with new Date().
 */

// ---------------------------------------------------------------------------
// Requests (camelCase)
// ---------------------------------------------------------------------------

export type BudgetBand = "budget" | "balanced" | "premium";
export type PlaceSlot = "stay" | "before_show" | "after_show" | "explore";
export type TripLang = "en" | "hi" | "hinglish";

export interface TripPreferences {
  budgetBand?: BudgetBand;
  hotelMinStars?: number;
  maxDistanceKm?: number;
  vegOnly?: boolean;
  interests?: string[];
  travellingSolo?: boolean;
  extraDays?: number;
  rooms?: number;
  lang?: TripLang;
}

export interface CreateTripRequest {
  eventId: number;
  originCity?: string;
  members?: { userId: number; originCity?: string }[];
  prefs?: TripPreferences;
}

export interface MoveItemRequest {
  ifVersion: number;
  slot?: PlaceSlot;
  day?: number;
  start?: string;
}

export type OpenDecisionRequest =
  | { kind: "variant" }
  | { kind: "swap"; itemId: string; placeId: string }
  | { kind: "lock" | "unlock"; slot: PlaceSlot }
  | { kind: "pref"; changes?: TripPreferences; reset?: ("hotelMinStars" | "rooms")[] };

// ---------------------------------------------------------------------------
// Responses (snake_case)
// ---------------------------------------------------------------------------

export type Slot =
  | "travel_in"
  | "stay"
  | "before_show"
  | "show"
  | "after_show"
  | "return"
  | "explore"
  | "travel_out";

export interface Money {
  min: number;
  max: number;
  currency: string;
}

export interface Price extends Money {
  unit: "night" | "person" | "trip" | string;
  confidence: "estimate" | "range" | "verified" | string;
  source?: string;
  fetched_at?: string;
  room?: string;
  board?: string;
  refundable?: boolean;
}

export interface BookLink {
  provider: string;
  label: string;
  url: string;
  tracked_url: string;
  affiliate?: boolean;
}

export interface TripPlace {
  name: string;
  kind: string;
  lat: number;
  lng: number;
  stars: number | null;
  cuisine: string | null;
  veg: boolean;
  opening_hours: string;
  km_to_venue: number;
  maps_url: string | null;
  guest_rating: number | null;
  reviews: number | null;
  photo: string | null;
  source: string;
}

export interface ItemVotes {
  up: number;
  down: number;
  by: Record<string, number>;
}

export interface TripItem {
  item_id: string;
  slot: Slot;
  slot_label: string;
  day: number;
  start: string | null;
  end: string | null;
  fixed: boolean;
  member_id: number | null;
  ref: { kind: "hotel" | "place" | "event" | "route" | string; id: string };
  title: string;
  why: string;
  note: string;
  price: Price | null;
  book: BookLink[];
  added_by: string;
  booking_status: string;
  locked: boolean;
  votes: ItemVotes;
  warnings: string[];
  place?: TripPlace;
  mode?: "train" | "flight" | string;
  train?: Record<string, unknown>;
  flight?: {
    airline: string;
    flight_number: string;
    departs: string;
    arrives: string;
    stops: number;
    same_day: boolean;
    from: string;
    to: string;
  };
}

export interface TripMember {
  user_id: number;
  first_name: string;
  origin_city: string;
  role: "creator" | "member" | string;
}

export interface Costs {
  per_person: Money;
  lines: { item_id: string; title: string; min: number; max: number; confidence: string }[];
  members: number;
  rooms: number;
  nights: number;
  not_included: string[];
  per_member: Record<string, Money>;
}

export type DecisionStatus =
  | "open"
  | "passed"
  | "applied"
  | "failed"
  | "rejected"
  | "tied"
  | "expired";

export interface Decision {
  decision_id: string;
  kind: "variant" | "swap" | "lock" | "unlock" | "pref" | string;
  payload: Record<string, unknown>;
  options: string[];
  question: string;
  opened_by: number | null;
  deadline: string;
  status: DecisionStatus | string;
  result: unknown;
  tally: Record<string, number>;
  votes: Record<string, string>;
}

export interface PendingJob {
  job_id: string;
  kind: "draft" | "chat" | "decision" | string;
  status: string;
  run_after?: string;
}

export interface Trip {
  trip_id: string;
  version: number;
  clan_id: number | null;
  event: {
    event_id: number;
    title: string;
    city: string;
    venue_name: string;
    venue_lat: number;
    venue_lng: number;
    start_time: string;
    gates_open: string;
    end_time: string;
  };
  timeline: {
    arrive_by: string;
    check_in: string;
    gates_open: string;
    show_start: string;
    show_end: string;
    late_finish: boolean;
    check_out: string;
    depart_after: string;
    show_day: string;
    days: number;
  };
  members: TripMember[];
  preferences: {
    budget_band: BudgetBand;
    hotel_min_stars: number | null;
    max_distance_km: number;
    veg_only: boolean;
    interests: string[];
    travelling_solo: boolean;
    extra_days: number;
    rooms: number | null;
    lang: string;
  };
  locks: Record<string, string>;
  items: TripItem[];
  map: { item_id: string | null; slot: string; name: string; lat: number; lng: number }[];
  costs: Costs;
  variants: Partial<Record<BudgetBand, { stay: string; cost_per_person: Money }>>;
  decisions: Decision[];
  warnings: string[];
  booking_disclosure: string;
  pending_jobs: PendingJob[];
}

export interface CreateTripResponse {
  trip_id: string;
  job_id: string;
  trip: Trip;
}

export interface TripSummary {
  trip_id: string;
  title: string;
  city: string;
  updated_at: string;
}

export interface CardActionResponse {
  result: { ok: boolean; version: number; warnings: string[] };
  trip: Trip;
}

export interface SendMessageResponse {
  turn_id: string;
  message_seq: number;
  queued_behind: number;
}

export interface ChatMessage {
  seq: number;
  role: "user" | "assistant" | string;
  sender_id: number | null;
  content: string;
  model: string | null;
  created_at: string;
}

export interface VoiceResponse {
  text: string;
  lang: string;
  seconds: number;
}

export interface Reminder {
  at: string;
  kind: string;
  text: string;
  member_ids: number[] | null;
  item_id: string | null;
}

// ---------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8080"
).replace(/\/$/, "");

type RequestOptions = Parameters<typeof customFetch>[1];

let refreshInFlight: Promise<boolean> | null = null;

/**
 * Spring answers an expired access token with a bare 403 (no `message`), not 401, so the
 * shared fetch never refreshes it. A trip 403 with a message ("You are not a member of
 * this trip") is a real refusal and must not be retried.
 */
export function isAuthRejection(status: number, data: unknown): boolean {
  if (status === 401) return true;
  if (status !== 403) return false;
  return !readMessage(data);
}

/** Refreshes the access token once for all concurrent callers. */
export function refreshAccessTokenOnce(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = refreshSession()
      .then((response) => {
        if (!response?.accessToken) return false;
        setAccessToken(response.accessToken);
        return true;
      })
      .catch(() => false)
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  try {
    return await customFetch<T>(path, options);
  } catch (error) {
    if (
      error instanceof ApiError &&
      isAuthRejection(error.status, error.data) &&
      (await refreshAccessTokenOnce())
    ) {
      return customFetch<T>(path, options);
    }
    throw error;
  }
}

function json(method: string, body?: unknown): RequestOptions {
  return {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
  };
}

const trip = (tripId: string) => `/api/trips/${encodeURIComponent(tripId)}`;

export const tripApi = {
  createTrip: (body: CreateTripRequest) =>
    request<CreateTripResponse>("/api/trips", json("POST", body)),

  getMyTrips: () => request<{ trips: TripSummary[] }>("/api/trips"),

  getTrip: (tripId: string) => request<Trip>(trip(tripId)),

  getMessages: (tripId: string, after = 0) =>
    request<{ messages: ChatMessage[] }>(`${trip(tripId)}/messages?after=${after}`),

  sendMessage: (tripId: string, text: string) =>
    request<SendMessageResponse>(`${trip(tripId)}/messages`, json("POST", { text })),

  transcribe: (tripId: string, audio: Blob, filename: string) => {
    const form = new FormData();
    form.append("audio", audio, filename);
    return request<VoiceResponse>(`${trip(tripId)}/voice`, { method: "POST", body: form });
  },

  moveItem: (tripId: string, itemId: string, body: MoveItemRequest) =>
    request<CardActionResponse>(
      `${trip(tripId)}/items/${encodeURIComponent(itemId)}`,
      json("PATCH", body),
    ),

  removeItem: (tripId: string, itemId: string, ifVersion: number) =>
    request<CardActionResponse>(
      `${trip(tripId)}/items/${encodeURIComponent(itemId)}?ifVersion=${ifVersion}`,
      { method: "DELETE" },
    ),

  undo: (tripId: string, ifVersion: number) =>
    request<CardActionResponse>(`${trip(tripId)}/undo`, json("POST", { ifVersion })),

  getReminders: (tripId: string) =>
    request<{ version: number; reminders: Reminder[] }>(`${trip(tripId)}/timeline-events`),

  addMember: (tripId: string, userId: number, originCity?: string) =>
    request<CardActionResponse>(
      `${trip(tripId)}/members`,
      json("POST", { userId, originCity: originCity || undefined }),
    ),

  updateMyOrigin: (tripId: string, originCity: string) =>
    request<CardActionResponse>(`${trip(tripId)}/members/me`, json("PATCH", { originCity })),

  leaveTrip: (tripId: string) =>
    request<CardActionResponse>(`${trip(tripId)}/members/me`, { method: "DELETE" }),

  removeMember: (tripId: string, memberId: number) =>
    request<CardActionResponse>(`${trip(tripId)}/members/${memberId}`, { method: "DELETE" }),

  voteItem: (tripId: string, itemId: string, value: 1 | -1 | 0) =>
    request<ItemVotes>(
      `${trip(tripId)}/items/${encodeURIComponent(itemId)}/vote`,
      json("POST", { value }),
    ),

  openDecision: (tripId: string, body: OpenDecisionRequest) =>
    request<Decision>(`${trip(tripId)}/decisions`, json("POST", body)),

  voteDecision: (tripId: string, decisionId: string, option: string) =>
    request<Decision>(
      `${trip(tripId)}/decisions/${encodeURIComponent(decisionId)}/vote`,
      json("POST", { option }),
    ),

  listDecisions: (tripId: string) =>
    request<{ decisions: Decision[] }>(`${trip(tripId)}/decisions`),

  eraseMyTripData: () =>
    request<{ messages_deleted: number; memberships_removed: number }>("/api/trips/me/data", {
      method: "DELETE",
    }),
};

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

function readMessage(data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const message = (data as { message?: unknown }).message;
  return typeof message === "string" && message.trim() ? message.trim() : null;
}

export function tripErrorStatus(error: unknown): number | null {
  return error instanceof ApiError ? error.status : null;
}

/** The text to show for a failed trip call: the backend's `message` where there is one. */
export function tripErrorMessage(error: unknown, fallback = "Something went wrong. Try again."): string {
  if (error instanceof ApiError) {
    const message = readMessage(error.data);
    if (error.status >= 502) {
      return message ?? "The trip planner is unavailable right now. Try again in a minute.";
    }
    // "stale version 0: the trip is at v4; refetch" is meant for code, not people.
    if (error.status === 409 && (!message || /stale version/i.test(message))) {
      return "The trip just changed. Check it and try again.";
    }
    if (message) return message;
    if (error.status === 403) return "Your session has expired. Sign in again.";
    if (error.status === 404) return "We couldn't find that trip.";
    if (error.status === 413) return "That recording is too long. Keep it under a minute or two.";
    if (error.status === 429) return "Too many requests. Wait a little and try again.";
    return fallback;
  }
  if (error instanceof TypeError) {
    return "We couldn't reach Amigo. Check your connection and try again.";
  }
  return error instanceof Error && error.message ? error.message : fallback;
}
