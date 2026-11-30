import type {
  BuddiesFeed,
  Conversation,
  ConversationSummary,
  Notification,
} from "@workspace/api-client-react";

export type NotificationBucket = "buddy" | "events" | "messages" | "system";

export type EnrichedNotification = Notification & {
  actorName?: string | null;
  actorUserName?: string | null;
  actorAvatarUrl?: string | null;
  type?: string | null;
  requestId?: string | null;
  chatId?: string | null;
};

function unwrapPayloadObject(payload: unknown): Record<string, unknown> | null {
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

function extractArrayFromPayload<T>(
  payload: unknown,
  keys: string[],
): T[] {
  if (Array.isArray(payload)) {
    return payload as T[];
  }
  const record = unwrapPayloadObject(payload);
  if (record) {
    for (const key of keys) {
      if (Array.isArray(record[key])) {
        return record[key] as T[];
      }
    }
  }
  return [];
}

export function normalizeNotificationList(
  payload: unknown,
): EnrichedNotification[] {
  return extractArrayFromPayload<EnrichedNotification>(payload, [
    "notifications",
    "content",
    "items",
    "results",
    "data",
  ]);
}

export function normalizeConversationList(
  payload: unknown,
): ConversationSummary[] {
  return extractArrayFromPayload<ConversationSummary>(payload, [
    "conversations",
    "content",
    "items",
    "results",
    "data",
  ]);
}

export function normalizeConversationDetail(
  payload: unknown,
): Conversation | null {
  const record = unwrapPayloadObject(payload);
  if (!record) return null;
  const person = record.person;
  if (typeof person !== "object" || person === null) return null;
  return {
    person: person as Conversation["person"],
    messages: Array.isArray(record.messages)
      ? (record.messages as Conversation["messages"])
      : [],
  };
}

export function normalizeBuddiesFeed(
  payload: unknown,
): BuddiesFeed & { outgoingRequests: BuddiesFeed["requests"] } {
  const record = unwrapPayloadObject(payload);
  const rawConnections = Array.isArray(payload)
    ? payload
    : Array.isArray(record?.connections)
      ? record.connections
      : Array.isArray(record?.amigos)
        ? record.amigos
        : Array.isArray(record?.buddies)
          ? record.buddies
          : Array.isArray(record?.friends)
            ? record.friends
            : [];

  const acceptedConnections = (rawConnections as Array<Record<string, unknown>>).filter((item) => {
    const rawStatus = String(item?.connectionStatus ?? item?.status ?? "").toUpperCase();
    if (!rawStatus) return true;
    return rawStatus !== "PENDING" && rawStatus !== "REJECTED" && rawStatus !== "DECLINED";
  }) as unknown as BuddiesFeed["connections"];

  return {
    upcomingPlans: Array.isArray(record?.upcomingPlans)
      ? (record.upcomingPlans as BuddiesFeed["upcomingPlans"])
      : [],
    requests: Array.isArray(record?.requests)
      ? (record.requests as BuddiesFeed["requests"])
      : [],
    outgoingRequests: Array.isArray(record?.outgoingRequests)
      ? (record.outgoingRequests as BuddiesFeed["requests"])
      : [],
    connections: acceptedConnections,
    suggestions: Array.isArray(record?.suggestions)
      ? (record.suggestions as BuddiesFeed["suggestions"])
      : [],
  };
}

export function formatApiErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function classifyNotification(
  notification: EnrichedNotification,
): NotificationBucket {
  const cat = (notification.category ?? "").toLowerCase();
  const type = (notification.type ?? "").toLowerCase();
  const msg = (notification.message ?? "").toLowerCase();

  if (
    cat.includes("message") ||
    cat.includes("chat") ||
    type.includes("message") ||
    type.includes("chat") ||
    msg.includes("sent you a message") ||
    msg.includes("new message")
  ) {
    return "messages";
  }

  if (
    cat.includes("buddy") ||
    cat.includes("connection") ||
    cat.includes("friend") ||
    type.includes("buddy") ||
    type.includes("connection") ||
    msg.includes("buddy request") ||
    msg.includes("connection request") ||
    msg.includes("accepted your connection") ||
    msg.includes("accepted your buddy") ||
    msg.includes("wants to connect")
  ) {
    return "buddy";
  }

  if (
    notification.eventId ||
    cat.includes("event") ||
    type.includes("event") ||
    msg.includes("event") ||
    msg.includes("join request") ||
    msg.includes("cancelled") ||
    msg.includes("updated")
  ) {
    return "events";
  }

  return "system";
}

export function getNotificationHref(
  notification: EnrichedNotification,
): string | null {
  const bucket = classifyNotification(notification);
  if (bucket === "messages") {
    return "/my-amigos?tab=chats";
  }
  if (bucket === "buddy") {
    return "/notifications?tab=buddy-requests";
  }
  if (notification.eventId) {
    return `/events/${notification.eventId}`;
  }
  if (notification.personId) {
    return `/profile/${encodeURIComponent(notification.actorUserName || notification.personId)}`;
  }
  return null;
}

export function formatNotificationTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}
