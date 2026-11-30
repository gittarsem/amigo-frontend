import { ApiError } from "@workspace/api-client-react";
import api from "./axios";

export type InterestCategory =
  | "MOVIES"
  | "MUSIC"
  | "THEATRE"
  | "COMEDY"
  | "ARTS_AND_CRAFTS"
  | "TECHNOLOGY"
  | "PHOTOGRAPHY"
  | "FOOD"
  | "SPORTS";

export type EventStatus =
  | "PENDING_REVIEW"
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "NEEDS_INFORMATION"
  | "CANCELLED"
  | "COMPLETED";

export type EventSource = "ADMIN" | "USER";

export type ParticipationStatus =
  | "NONE"
  | "GOING"
  | "PENDING"
  | "ACCEPTED"
  | "REJECTED";

export type JoinRequestStatus = "PENDING" | "ACCEPTED" | "REJECTED";

export interface EventParticipantPublicProfileDTO {
  id?: number | string;
  userId?: number | string;
  userName?: string | null;
  name?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  profileImage?: string | null;
  profileImageUrl?: string | null;
  avatarUrl?: string | null;
  bio?: string | null;
  city?: string | null;
  location?: string | null;
  interests?: string[];
  gender?: string | null;
}

export interface EventParticipantDTO {
  userId: number | string;
  userName: string;
  name?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  profileImage?: string | null;
  profileImageUrl?: string | null;
  bio?: string | null;
  city?: string | null;
  location?: string | null;
  distance?: string | null;
  interests?: string[];
  gender?: string | null;
  registrationStatus?: string | null;
  participationStatus?: ParticipationStatus | string | null;
  joinedAt?: string | null;
  role?: string | null;
  publicProfile?: EventParticipantPublicProfileDTO | null;
}

export interface EventJoinRequestDTO {
  id: number | string;
  eventId: number | string;
  userId: number | string;
  userName: string;
  firstName?: string | null;
  lastName?: string | null;
  profileImageUrl?: string | null;
  bio?: string | null;
  message?: string | null;
  status: JoinRequestStatus;
  createdAt: string;
}

export interface EventCreatorDTO {
  id?: number | string;
  userName?: string;
  firstName?: string | null;
  lastName?: string | null;
  profileImageUrl?: string | null;
  bio?: string | null;
}

export interface EventRequestDTO {
  title: string;
  description: string;
  category: InterestCategory;
  tags: string[];
  venueName: string;
  address: string;
  latitude: number;
  longitude: number;
  startTime: string;
  endTime: string;
  budget: number | null;
  organizerName: string;
  officialUrl: string;
  ticketUrl: string;
  posterUrl: string;
  supportingInformation: string;
  capacity?: number | null;
  sourceType?: EventSource;
  status?: EventStatus;
}

export interface EventReview {
  decision: "APPROVED" | "REJECTED" | "PENDING_REVIEW" | "NEEDS_INFORMATION";
  messageToSubmitter: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
}

export interface EventResponse {
  id: number;
  title: string;
  description: string;
  category: InterestCategory;
  tags: string[];
  venueName: string;
  address: string;
  city?: string | null;
  latitude: number;
  longitude: number;
  startTime: string;
  endTime: string;
  budget: number | null;
  organizerName: string | null;
  officialUrl: string | null;
  ticketUrl: string | null;
  posterUrl: string | null;
  status: EventStatus;
  source?: EventSource;
  sourceType?: EventSource;
  createdByRole?: string;
  createdByUserId: number;
  createdByUserName: string;
  creator?: EventCreatorDTO | null;
  attendeeCount?: number;
  participantCount?: number;
  capacity?: number | null;
  participationStatus?: ParticipationStatus;
  myRequestId?: number | string | null;
  participants?: EventParticipantDTO[];
  review: EventReview | null;
  createdAt: string;
  updatedAt: string;
}

export type EventSortOption = "upcoming" | "recent" | "popular";

export interface EventFilterParams {
  search?: string;
  city?: string;
  date?: string;
  startDate?: string;
  endDate?: string;
  category?: string;
  source?: EventSource | "";
  sort?: EventSortOption;
  page?: number;
  size?: number;
}

export interface PaginatedEventsResponse {
  content: EventResponse[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface ParticipationActionResponse {
  status?: ParticipationStatus;
  attendeeCount?: number;
  participantCount?: number;
  requestId?: number | string;
}

export interface EventImportResult {
  title?: string;
  description?: string;
  venueName?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  category?: InterestCategory;
  tags?: string[];
  startTime?: string;
  endTime?: string;
  officialUrl: string;
  ticketUrl: string;
  posterUrl?: string;
  organizerName?: string;
  budget?: number | null;
  warnings: string[];
}

function isEventImportResult(value: unknown): value is EventImportResult {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const result = value as Record<string, unknown>;
  return (
    typeof result.officialUrl === "string" &&
    typeof result.ticketUrl === "string" &&
    Array.isArray(result.warnings) &&
    result.warnings.every((warning) => typeof warning === "string")
  );
}

export function parseEventDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const ms = value < 1e12 ? value * 1000 : value;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (Array.isArray(value) && value.length >= 3) {
    const [year, month, day, hour = 0, minute = 0, second = 0] = value.map(Number);
    if ([year, month, day].every(Number.isFinite)) {
      const d = new Date(year, month - 1, day, hour, minute, second);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(trimmed)
      ? trimmed.replace(" ", "T")
      : trimmed;
    const d = new Date(normalized);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function normalizeDateString(value: unknown): string {
  if (typeof value === "string") return value;
  const parsed = parseEventDate(value);
  return parsed ? parsed.toISOString() : "";
}

function normalizeEventRecord(raw: unknown): EventResponse | null {
  if (typeof raw !== "object" || raw === null) return null;
  const outer = raw as Record<string, unknown>;
  const item =
    typeof outer.event === "object" && outer.event !== null && !Array.isArray(outer.event)
      ? (outer.event as Record<string, unknown>)
      : outer;

  const source = resolveEventSource({
    source: typeof item.source === "string" ? (item.source as EventSource) : undefined,
    sourceType: typeof item.sourceType === "string" ? (item.sourceType as EventSource) : undefined,
    createdByRole: typeof item.createdByRole === "string" ? item.createdByRole : undefined,
  });

  return {
    ...(item as unknown as EventResponse),
    source,
    sourceType: source,
    startTime: normalizeDateString(item.startTime),
    endTime: normalizeDateString(item.endTime),
    createdAt: normalizeDateString(item.createdAt),
    updatedAt: normalizeDateString(item.updatedAt),
    tags: Array.isArray(item.tags) ? item.tags.filter((t): t is string => typeof t === "string") : [],
  };
}

function unwrapEventPayloadRecord(payload: unknown): Record<string, unknown> | null {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return null;
  }
  const record = payload as Record<string, unknown>;
  for (const wrapperKey of ["data", "result"]) {
    const inner = record[wrapperKey];
    if (typeof inner === "object" && inner !== null && !Array.isArray(inner)) {
      return inner as Record<string, unknown>;
    }
  }
  return record;
}

function normalizeEventListPayload(payload: unknown): EventResponse[] {
  if (Array.isArray(payload)) {
    return payload
      .map(normalizeEventRecord)
      .filter((item): item is EventResponse => item !== null);
  }
  const record = unwrapEventPayloadRecord(payload);
  if (record) {
    for (const key of ["content", "events", "items", "results", "data"]) {
      if (Array.isArray(record[key])) {
        return (record[key] as unknown[])
          .map(normalizeEventRecord)
          .filter((item): item is EventResponse => item !== null);
      }
    }
  }
  return [];
}

function normalizePaginatedEvents(
  payload: unknown,
  fallbackPage = 0,
  fallbackSize = 12,
): PaginatedEventsResponse {
  if (Array.isArray(payload)) {
    const items = normalizeEventListPayload(payload);
    return {
      content: items,
      page: fallbackPage,
      size: fallbackSize,
      totalElements: items.length,
      totalPages: Math.max(1, Math.ceil(items.length / fallbackSize)),
    };
  }

  const record = unwrapEventPayloadRecord(payload);
  if (record) {
    const content = normalizeEventListPayload(record);
    const page =
      typeof record.page === "number"
        ? record.page
        : typeof record.number === "number"
          ? record.number
          : fallbackPage;
    const size =
      typeof record.size === "number" && record.size > 0
        ? record.size
        : fallbackSize;
    const totalElements =
      typeof record.totalElements === "number"
        ? record.totalElements
        : content.length;
    const totalPages =
      typeof record.totalPages === "number" && record.totalPages > 0
        ? record.totalPages
        : Math.max(1, Math.ceil(totalElements / size));

    return {
      content,
      page,
      size,
      totalElements,
      totalPages,
    };
  }

  throw new Error(
    "The events service returned an unexpected response. Please try again.",
  );
}

export function resolveEventSource(
  event: Pick<EventResponse, "source" | "sourceType" | "createdByRole">,
): EventSource {
  const rawSource = (event.source ?? event.sourceType ?? "")
    .toString()
    .trim()
    .toUpperCase();
  if (rawSource === "ADMIN" || rawSource === "USER") {
    return rawSource;
  }
  if (event.createdByRole?.toUpperCase() === "ADMIN") {
    return "ADMIN";
  }
  return "USER";
}

export function isApprovedPublicEvent(
  event: Pick<EventResponse, "status" | "review">,
): boolean {
  const status = (event.status ?? event.review?.decision ?? "")
    .toString()
    .trim()
    .toUpperCase();
  return !status || status === "APPROVED";
}

function normalizeParticipantRecord(raw: unknown): EventParticipantDTO | null {
  if (typeof raw !== "object" || raw === null) return null;
  const item = raw as Record<string, unknown>;
  const nested =
    typeof item.publicProfile === "object" && item.publicProfile !== null
      ? (item.publicProfile as Record<string, unknown>)
      : null;

  const pickStr = (...vals: unknown[]): string | null => {
    for (const v of vals) {
      if (typeof v === "string" && v.trim().length > 0) return v.trim();
    }
    return null;
  };

  const userId =
    (item.userId as string | number | undefined) ??
    (nested?.userId as string | number | undefined) ??
    (nested?.id as string | number | undefined) ??
    (item.id as string | number | undefined) ??
    "";
  const userName =
    pickStr(item.userName, nested?.userName, item.username, nested?.username) ??
    (userId ? `user-${userId}` : "member");
  const fullName = pickStr(item.name, nested?.name);
  const firstName =
    pickStr(item.firstName, nested?.firstName) ??
    (fullName ? fullName.split(/\s+/)[0] : null);
  const lastName =
    pickStr(item.lastName, nested?.lastName) ??
    (fullName && fullName.includes(" ")
      ? fullName.split(/\s+/).slice(1).join(" ")
      : null);
  const profileImageUrl = pickStr(
    item.profileImageUrl,
    item.profileImage,
    item.avatarUrl,
    nested?.profileImageUrl,
    nested?.profileImage,
    nested?.avatarUrl,
  );
  const participationStatus = pickStr(
    item.participationStatus,
    item.status,
  )?.toUpperCase();
  const registrationStatus =
    pickStr(item.registrationStatus, participationStatus) ?? "Confirmed";
  const rawInterests = Array.isArray(item.interests)
    ? item.interests
    : Array.isArray(nested?.interests)
      ? nested.interests
      : [];

  return {
    userId,
    userName,
    name: fullName,
    firstName,
    lastName,
    profileImage: profileImageUrl,
    profileImageUrl,
    bio: pickStr(item.bio, nested?.bio),
    city: pickStr(item.city, nested?.city),
    location: pickStr(item.location, nested?.location, item.city, nested?.city),
    distance: pickStr(item.distance),
    interests: rawInterests.filter((t): t is string => typeof t === "string"),
    gender: pickStr(item.gender, nested?.gender),
    registrationStatus,
    participationStatus: participationStatus ?? null,
    joinedAt: pickStr(item.joinedAt, item.createdAt),
    role: pickStr(item.role),
    publicProfile: nested as EventParticipantPublicProfileDTO | null,
  };
}

function extractParticipantsArray(payload: unknown): EventParticipantDTO[] {
  if (Array.isArray(payload)) {
    return payload
      .map(normalizeParticipantRecord)
      .filter((p): p is EventParticipantDTO => p !== null);
  }
  const record = unwrapEventPayloadRecord(payload);
  if (record) {
    for (const key of ["participants", "content", "items", "results", "data"]) {
      if (Array.isArray(record[key])) {
        return (record[key] as unknown[])
          .map(normalizeParticipantRecord)
          .filter((p): p is EventParticipantDTO => p !== null);
      }
    }
  }
  return [];
}

function normalizeJoinRequestRecord(raw: unknown): EventJoinRequestDTO | null {
  if (typeof raw !== "object" || raw === null) return null;
  const item = raw as Record<string, unknown>;
  const nested =
    (typeof item.user === "object" && item.user !== null
      ? (item.user as Record<string, unknown>)
      : null) ??
    (typeof item.publicProfile === "object" && item.publicProfile !== null
      ? (item.publicProfile as Record<string, unknown>)
      : null) ??
    (typeof item.requestedBy === "object" && item.requestedBy !== null
      ? (item.requestedBy as Record<string, unknown>)
      : null) ??
    (typeof item.requester === "object" && item.requester !== null
      ? (item.requester as Record<string, unknown>)
      : null) ??
    (typeof item.applicant === "object" && item.applicant !== null
      ? (item.applicant as Record<string, unknown>)
      : null) ??
    (typeof item.sender === "object" && item.sender !== null
      ? (item.sender as Record<string, unknown>)
      : null);

  const pickStr = (...vals: unknown[]): string | null => {
    for (const v of vals) {
      if (typeof v === "string" && v.trim().length > 0) return v.trim();
    }
    return null;
  };

  const userId =
    (item.userId as string | number | undefined) ??
    (item.requesterId as string | number | undefined) ??
    (item.applicantId as string | number | undefined) ??
    (item.senderId as string | number | undefined) ??
    (item.participantId as string | number | undefined) ??
    (item.memberId as string | number | undefined) ??
    (nested?.userId as string | number | undefined) ??
    (nested?.id as string | number | undefined) ??
    "";
  const userName =
    pickStr(
      item.userName,
      item.username,
      item.requesterUserName,
      item.requesterUsername,
      nested?.userName,
      nested?.username,
    ) ?? "";
  const fullName = pickStr(item.name, nested?.name);
  const firstName =
    pickStr(item.firstName, nested?.firstName) ??
    (fullName ? fullName.split(/\s+/)[0] : null);
  const lastName =
    pickStr(item.lastName, nested?.lastName) ??
    (fullName && fullName.includes(" ")
      ? fullName.split(/\s+/).slice(1).join(" ")
      : null);
  const profileImageUrl = pickStr(
    item.profileImageUrl,
    item.profileImage,
    item.avatarUrl,
    nested?.profileImageUrl,
    nested?.profileImage,
    nested?.avatarUrl,
  );
  const status = (pickStr(item.status) ?? "PENDING").toUpperCase() as JoinRequestStatus;

  return {
    id: (item.id as string | number | undefined) ?? "",
    eventId: (item.eventId as string | number | undefined) ?? "",
    userId,
    userName,
    firstName,
    lastName,
    profileImageUrl,
    bio: pickStr(item.bio, nested?.bio),
    message: pickStr(item.message),
    status,
    createdAt: pickStr(item.createdAt) ?? "",
  };
}

export const eventApi = {
  getEvents: async (category?: string): Promise<EventResponse[]> => {
    const query = category ? `?category=${encodeURIComponent(category)}` : "";
    const payload = await api.get<unknown>(`/api/events${query}`, {
      responseType: "json",
    });
    return normalizeEventListPayload(payload);
  },

  discoverEvents: async (
    params: EventFilterParams = {},
  ): Promise<PaginatedEventsResponse> => {
    const searchParams = new URLSearchParams();
    if (params.search?.trim()) searchParams.set("search", params.search.trim());
    if (params.city?.trim()) searchParams.set("city", params.city.trim());
    if (params.date?.trim()) searchParams.set("date", params.date.trim());
    if (params.startDate?.trim()) searchParams.set("startDate", params.startDate.trim());
    if (params.endDate?.trim()) searchParams.set("endDate", params.endDate.trim());
    if (params.category?.trim()) {
      searchParams.set("category", params.category.trim());
    }
    if (params.source) searchParams.set("source", params.source);
    if (typeof params.page === "number") {
      searchParams.set("page", String(params.page));
    }
    if (typeof params.size === "number") {
      searchParams.set("size", String(params.size));
    }

    const query = searchParams.toString();
    const payload = await api.get<unknown>(
      `/api/events${query ? `?${query}` : ""}`,
      { responseType: "json" },
    );
    return normalizePaginatedEvents(
      payload,
      params.page ?? 0,
      params.size ?? 12,
    );
  },

  getEvent: (id: string | number) => api.get<EventResponse>(`/api/events/${id}`),

  getEventParticipants: async (
    id: string | number,
  ): Promise<EventParticipantDTO[]> => {
    try {
      const payload = await api.get<unknown>(`/api/events/${id}/participants`);
      const list = extractParticipantsArray(payload);
      if (list.length > 0 || Array.isArray(payload)) {
        return list;
      }
    } catch {
      // Fallback to participants embedded in GET /api/events/{id}
    }

    const detail = await api.get<unknown>(`/api/events/${id}`);
    const embedded = extractParticipantsArray(detail);
    if (embedded.length > 0) return embedded;
    if (typeof detail === "object" && detail !== null) {
      const record = detail as Record<string, unknown>;
      if (typeof record.event === "object" && record.event !== null) {
        return extractParticipantsArray(record.event);
      }
    }
    return [];
  },

  getUserHostedEvents: async (username: string): Promise<EventResponse[]> => {
    try {
      const payload = await api.get<unknown>(
        `/api/users/${encodeURIComponent(username)}/events`,
      );
      return normalizeEventListPayload(payload);
    } catch {
      const all = await eventApi.getEvents();
      const target = username.trim().toLowerCase();
      return all.filter(
        (e) =>
          isApprovedPublicEvent(e) &&
          resolveEventSource(e) !== "ADMIN" &&
          (e.createdByUserName?.trim().toLowerCase() === target ||
            String(e.createdByUserId ?? "").toLowerCase() === target),
      );
    }
  },

  createEvent: (data: EventRequestDTO) =>
    api.post<EventResponse>("/api/events", data),

  updateEvent: (id: string | number, data: EventRequestDTO) =>
    api.put<EventResponse>(`/api/events/${id}`, data),

  deleteEvent: (id: string | number) =>
    api.delete<void>(`/api/events/${id}`),

  /** @deprecated Use deleteEvent */
  cancelEvent: (id: string | number) =>
    api.delete<EventResponse>(`/api/events/${id}`),

  getMyEvents: async (): Promise<EventResponse[]> => {
    try {
      const payload = await api.get<unknown>("/api/events/my-events");
      return normalizeEventListPayload(payload);
    } catch (error) {
      // Fallback when /api/events/my-events returns 400/404 on some backend builds
      const allPayload = await api.get<unknown>("/api/events");
      const all = normalizeEventListPayload(allPayload);
      const going = all.filter(
        (e) =>
          e.participationStatus === "GOING" ||
          e.participationStatus === "ACCEPTED",
      );
      if (going.length > 0 || (error instanceof ApiError && [400, 404].includes(error.status))) {
        return going;
      }
      throw error;
    }
  },

  getCreatedByMe: async (): Promise<EventResponse[]> => {
    const payload = await api.get<unknown>("/api/events/created-by-me");
    return normalizeEventListPayload(payload);
  },

  joinEvent: (id: string | number) =>
    api.post<ParticipationActionResponse>(`/api/events/${id}/join`),

  leaveEvent: (id: string | number) =>
    api.delete<ParticipationActionResponse>(`/api/events/${id}/leave`),

  getEventRequests: async (
    id: string | number,
  ): Promise<EventJoinRequestDTO[]> => {
    const payload = await api.get<unknown>(`/api/events/${id}/requests`);
    let list: unknown[] = [];
    if (Array.isArray(payload)) {
      list = payload;
    } else if (typeof payload === "object" && payload !== null) {
      const record = payload as Record<string, unknown>;
      for (const key of ["requests", "incoming", "joinRequests", "content", "data", "items"]) {
        if (Array.isArray(record[key])) {
          list = record[key] as unknown[];
          break;
        }
      }
    }
    return list
      .map(normalizeJoinRequestRecord)
      .filter((r): r is EventJoinRequestDTO => r !== null);
  },

  sendJoinRequest: (id: string | number, message?: string) =>
    api.post<EventJoinRequestDTO>(
      `/api/events/${id}/requests`,
      message?.trim() ? { message: message.trim() } : {},
    ),

  acceptJoinRequest: (
    id: string | number,
    requestId: string | number,
  ) =>
    api.patch<EventJoinRequestDTO>(
      `/api/events/${id}/requests/${requestId}/accept`,
    ),

  rejectJoinRequest: (
    id: string | number,
    requestId: string | number,
  ) =>
    api.patch<EventJoinRequestDTO>(
      `/api/events/${id}/requests/${requestId}/reject`,
    ),

  importEventFromUrl: async (url: string): Promise<EventImportResult> => {
    const trimmed = url.trim();
    if (!trimmed) {
      throw new Error("Please enter an official event URL to import details.");
    }

    if (import.meta.env.DEV) {
      const response = await fetch("/api/event-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmed }),
      });

      let data: unknown;
      try {
        data = await response.json();
      } catch {
        throw new Error(
          "The event import service returned an unreadable response. Please restart the frontend dev server and try again.",
        );
      }

      if (!response.ok) {
        const message =
          typeof data === "object" &&
          data !== null &&
          "error" in data &&
          typeof data.error === "string"
            ? data.error
            : "We couldn't fetch that event page. Please check the link and try again.";
        throw new Error(message);
      }
      if (!isEventImportResult(data)) {
        throw new Error(
          "The event import service returned incomplete data. Please try again.",
        );
      }
      return data;
    }

    return api.post<EventImportResult>("/api/event-import", { url: trimmed });
  },
};
