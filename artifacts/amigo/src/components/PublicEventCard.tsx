import { Link, useLocation } from "wouter";
import { CalendarDays, MapPin, ShieldCheck, Users } from "lucide-react";

import {
  parseEventDate,
  resolveEventSource,
  type EventResponse,
  type ParticipationStatus,
} from "../api/eventApi";
import { useAuth } from "../auth/AuthProvider";
import { Avatar } from "./amigo-ui";

function formatEnum(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function displayEventDate(value: string) {
  const date = parseEventDate(value);
  return !date
    ? "Date TBD"
    : date.toLocaleString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
}

function getParticipationBadgeInfo(status?: ParticipationStatus): {
  label: string;
  tone: "going" | "pending" | "accepted" | "rejected";
} | null {
  switch (status) {
    case "GOING":
      return { label: "Going", tone: "going" };
    case "ACCEPTED":
      return { label: "Accepted", tone: "accepted" };
    case "PENDING":
      return { label: "Requested", tone: "pending" };
    case "REJECTED":
      return { label: "Declined", tone: "rejected" };
    default:
      return null;
  }
}

export function getCreatorDisplayName(event: EventResponse): string {
  const creatorFirst = event.creator?.firstName?.trim() ?? "";
  const creatorLast = event.creator?.lastName?.trim() ?? "";
  const full = `${creatorFirst} ${creatorLast}`.trim();
  return (
    full ||
    event.organizerName?.trim() ||
    event.createdByUserName ||
    "Community host"
  );
}

export function PublicEventCard({ event }: { event: EventResponse }) {
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const isAdminViewer = user?.role === "ADMIN";
  const source = resolveEventSource(event);
  const isAdminEvent = source === "ADMIN";
  const count = event.participantCount ?? event.attendeeCount ?? 0;
  const imageUrl =
    event.posterUrl ||
    "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=900&q=80";
  const badge = !isAdminViewer
    ? getParticipationBadgeInfo(event.participationStatus)
    : null;
  const creatorName = getCreatorDisplayName(event);
  const creatorUsername = event.createdByUserName;

  return (
    <Link
      href={`/events/${event.id}`}
      className="event-card discovery-event-card"
      data-testid={`card-event-${event.id}`}
    >
      <div className="event-image-wrap">
        <img src={imageUrl} alt={event.title} className="event-image" />
      </div>
      <div className="event-meta">
        <span>{formatEnum(event.category)}</span>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {event.budget !== null && event.budget !== undefined && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                padding: "2px 8px",
                borderRadius: 999,
                background: "#f3efe7",
                color: "#36332e",
              }}
            >
              {event.budget === 0 ? "Free" : `₹${event.budget}`}
            </span>
          )}
          <span className={`event-source-badge ${source.toLowerCase()}`}>
            {isAdminEvent ? "My Amigo" : "Community"}
          </span>
        </div>
      </div>
      <h3>{event.title}</h3>
      <p className="subtle">
        <CalendarDays size={14} />
        {displayEventDate(event.startTime)}
      </p>
      <p className="subtle">
        <MapPin size={14} />
        {[event.venueName, event.city ?? event.address]
          .filter(Boolean)
          .join(" · ") || "Location TBD"}
      </p>

      {isAdminEvent ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            marginTop: 4,
            fontSize: 13,
            color: "#5c5750",
          }}
        >
          <span
            style={{
              width: 24,
              height: 24,
              minWidth: 24,
              minHeight: 24,
              borderRadius: "50%",
              background: "#181715",
              color: "#ff6545",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
            aria-hidden="true"
          >
            <ShieldCheck size={14} />
          </span>
          <span>By My Amigo</span>
        </div>
      ) : creatorUsername ? (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            navigate(`/profile/${encodeURIComponent(creatorUsername)}`);
          }}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            marginTop: 4,
            padding: 0,
            border: "none",
            background: "transparent",
            cursor: "pointer",
            fontSize: 13,
            color: "#36332e",
            textAlign: "left",
          }}
          aria-label={`View ${creatorName}'s profile`}
        >
          <Avatar
            person={{
              id: event.createdByUserId,
              name: creatorName,
              profileImageUrl: event.creator?.profileImageUrl,
            }}
            size="sm"
          />
          <span style={{ textDecoration: "underline", textUnderlineOffset: 2 }}>
            {creatorName}
          </span>
        </button>
      ) : null}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: 6,
        }}
      >
        <span className="subtle">
          <Users size={13} style={{ marginRight: 4 }} />
          {count} going
        </span>
        {badge && (
          <span className={`participation-badge ${badge.tone}`}>
            {badge.label}
          </span>
        )}
      </div>
    </Link>
  );
}
