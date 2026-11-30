import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode, type TouchEvent } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { normalizeBuddiesFeed } from "../lib/notifications";
import {
  AudioLines,
  ArrowRight,
  ArrowUpRight,
  Compass,
  Heart,
  Loader2,
  MapPin,
  MessageCircle,
  Plus,
  Search,
  Send,
  Sparkles,
  Users,
  Check,
  ChevronLeft,
  ChevronRight,
  MapPinned,
  ShieldCheck,
  Fingerprint,
  CalendarDays,
  Clock3,
  Eye,
  LogOut,
  X,
  Inbox,
  Pencil,
  Trash2,
  Camera,
} from "lucide-react";

import {
  ApiError,
  customFetch,
  useListPeople,
  useGetPerson,
  useGetBuddies,
  useCreateConnection,
  useListClans,
  useCreateClan,
  useGetClan,
  useJoinClan,
  useListPlans,
  useCreatePlan,
  useJoinPlan,
  useRespondToConnection,
  useListConversations,
  useSendMessage,
  useGetConversation,
  useListNotifications,
  useUpdateNotification,
  useGetSettings,
  useUpdateSettings,
  useSearchAmigo,
  getGetBuddiesQueryKey,
  getGetClanQueryKey,
  getGetSettingsQueryKey,
  getListClansQueryKey,
  getListPlansQueryKey,
  getGetConversationQueryKey,
  getListConversationsQueryKey,
  getListNotificationsQueryKey,
  getSearchAmigoQueryKey,
} from "@workspace/api-client-react";

import type { SettingsUpdate } from "@workspace/api-client-react";

import {
  Avatar,
  Button,
  ClanCard,
  EmptyState,
  ErrorState,
  EventCard,
  LoadingRows,
  PageTitle,
  PersonCard,
  PlanRow,
  SectionHeading,
} from "../components/amigo-ui";

import {
  eventApi,
  parseEventDate,
  resolveEventSource,
  type EventParticipantDTO,
  type EventRequestDTO,
  type EventResponse,
  type EventSortOption,
  type EventSource,
  type InterestCategory,
  type ParticipationStatus,
} from "../api/eventApi";
import { EventJoinRequestsManager } from "../components/EventJoinRequestsManager";
import { ParticipantDiscoverySection } from "../components/ParticipantDiscoverySection";
import {
  eventQueryKeys,
  useAcceptJoinRequestMutation,
  useCreatedByMeEvents,
  useDeleteEventMutation,
  useDiscoverEvents,
  useEventJoinRequests,
  useEventParticipants,
  useJoinEventMutation,
  useLeaveEventMutation,
  useMyEvents,
  useRejectJoinRequestMutation,
  useSendJoinRequestMutation,
} from "../hooks/use-events";
import { tasteProfileApi } from "../api/tasteProfileApi";
import type { TasteProfileResponse } from "../types/tasteProfile";
import { useAuth } from "../auth/AuthProvider";

import { AttendeeStrip } from "../components/AttendeeStrip";
import { PublicEventCard } from "../components/PublicEventCard";
import { TravelMemoriesGallery } from "../components/TravelMemoriesGallery";
import {
  CreateEventModal as EventCreateModal,
  loadQuestionnaireQuestions,
  toInterestCategory,
  type BuddyQuestion,
} from "../components/CreateEventModal";
import { EventRequestsPanel } from "../components/EventRequestsPanel";
import { uploadImageToCloudinary } from "../lib/cloudinary";
import { useDiscoverUsers, useEventRequests, usePublicProfileByUsername } from "../hooks/use-connections";


const interests = [
  "Live music",
  "Coffee",
  "Outdoors",
  "Art",
  "Food",
  "Running",
  "Books",
  "Film",
];

const categories = [
  "Everything",
  "Movies",
  "Music",
  "Food",
  "Sports",
  "Art",
  "Comedy",
];

const DISCOVER_PENDING_ACTION_KEY = "amigo:discover-pending-action";

type DiscoverPendingAction = {
  action: "list" | "interest";
  category: string;
  eventId?: string;
  route: string;
};

function getDiscoverPendingAction(): DiscoverPendingAction | null {
  const stored = window.sessionStorage.getItem(DISCOVER_PENDING_ACTION_KEY);
  if (!stored) return null;

  try {
    const value: unknown = JSON.parse(stored);
    if (
      isRecord(value) &&
      (value.action === "list" || value.action === "interest") &&
      typeof value.category === "string" &&
      typeof value.route === "string" &&
      (value.eventId === undefined || typeof value.eventId === "string")
    ) {
      return {
        action: value.action,
        category: value.category,
        ...(typeof value.eventId === "string" ? { eventId: value.eventId } : {}),
        route: value.route,
      };
    }
  } catch {
    window.sessionStorage.removeItem(DISCOVER_PENDING_ACTION_KEY);
  }

  return null;
}

type AmigoProfile = {
  id: number;
  userId: number;
  userName: string;
  firstName: string;
  lastName: string;
  email: string;
  bio?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  city?: string | null;
  profileImageUrl?: string | null;
  emailVerified: boolean;
  faceVerified: boolean;
  livenessVerified: boolean;
  role?: string;
  [key: string]: unknown;
};

type InterestSelection = {
  category: string;
  tag: string;
};

type InterestGroup = {
  category: string;
  label: string;
  description: string;
  items: { tag: string; label: string }[];
};

type TasteOption = {
  id: string | number;
  text: string;
};

type TasteQuestion = {
  id: string | number;
  question: string;
  options: TasteOption[];
  category?: string;
};

type TasteProfile = {
  userId: number;
  version: number;
  initialized: boolean;
  dimensions?: Record<string, number>;
  confidence?: Record<string, number>;
  tags?: Record<string, number>;
};

async function amigoApi<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  return customFetch<T>(path, {
    ...init,
    responseType: "json",
  });
}

function getApiError(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

function formatEnum(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function ProfileField({
  label,
  value,
  onChange,
  required,
  prefix,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  prefix?: string;
}) {
  return (
    <label>
      {label}
      <div className="relative">
        {prefix && (
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-black/35">
            {prefix}
          </span>
        )}
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
          required={required}
          className={prefix ? "pl-9" : ""}
          style={prefix ? { paddingLeft: 38 } : undefined}
        />
      </div>
    </label>
  );
}

function VerificationCard({ label, verified }: { label: string; verified: boolean }) {
  return (
    <div className="rounded-2xl border border-black/10 bg-white p-4">
      <div className="flex items-center gap-3">
        <span className={`rounded-full p-2 ${verified ? "bg-[#ff6545]/10 text-[#ff6545]" : "bg-black/5 text-black/35"}`}>
          <ShieldCheck size={17} />
        </span>
        <div>
          <strong className="block text-sm text-[#202942]">{label}</strong>
          <small className="text-[#69738d]">{verified ? "Verified" : "Not verified yet"}</small>
        </div>
      </div>
    </div>
  );
}

const INTEREST_GROUPS: InterestGroup[] = [
  {
    category: "MUSIC",
    label: "Music",
    description: "The sounds and nights you naturally gravitate toward.",
    items: [
      { tag: "LIVE_MUSIC", label: "Live music" },
      { tag: "EDM", label: "EDM" },
      { tag: "HIP_HOP", label: "Hip-hop" },
      { tag: "BOLLYWOOD", label: "Bollywood" },
      { tag: "INDIE", label: "Indie" },
      { tag: "CONCERTS", label: "Concerts" },
    ],
  },
  {
    category: "NIGHTLIFE",
    label: "Nightlife",
    description: "Late nights, parties and the social energy around them.",
    items: [
      { tag: "CLUBS", label: "Clubs" },
      { tag: "PUBS", label: "Pubs & bars" },
      { tag: "PARTIES", label: "Parties" },
      { tag: "FESTIVALS", label: "Festivals" },
    ],
  },
  {
    category: "SPORTS",
    label: "Sports",
    description: "Things you watch, play or would show up for.",
    items: [
      { tag: "CRICKET", label: "Cricket" },
      { tag: "FOOTBALL", label: "Football" },
      { tag: "BADMINTON", label: "Badminton" },
      { tag: "FITNESS", label: "Fitness" },
      { tag: "RUNNING", label: "Running" },
    ],
  },
  {
    category: "TECHNOLOGY",
    label: "Technology",
    description: "Tech topics and spaces where curiosity turns into conversations.",
    items: [
      { tag: "AI", label: "AI" },
      { tag: "PROGRAMMING", label: "Programming" },
      { tag: "STARTUPS", label: "Startups" },
      { tag: "GAMING", label: "Gaming" },
    ],
  },
  {
    category: "MOVIES",
    label: "Movies & culture",
    description: "Stories, screens and fandoms you want to share.",
    items: [
      { tag: "MOVIES", label: "Movies" },
      { tag: "ANIME", label: "Anime" },
      { tag: "SERIES", label: "Series" },
      { tag: "HORROR", label: "Horror" },
    ],
  },
  {
    category: "SOCIAL",
    label: "Social & experiences",
    description: "How you like spending time with people.",
    items: [
      { tag: "MEETING_PEOPLE", label: "Meeting new people" },
      { tag: "GROUP_PLANS", label: "Group plans" },
      { tag: "TRAVEL", label: "Travel" },
      { tag: "FOOD", label: "Food adventures" },
      { tag: "COFFEE", label: "Coffee & conversations" },
    ],
  },
];

/* -------------------------------------------------------------------------- */
/* HOME                                                                       */
/* -------------------------------------------------------------------------- */

function HomeEventCard({ event }: { event: EventResponse }) {
  const date = new Date(event.startTime);
  const readableDate = Number.isNaN(date.getTime())
    ? "Date to be announced"
    : date.toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
      });

  return (
    <Link href={`/events/${event.id}`} className="home-event-card">
      <div className="home-event-poster">
        {event.posterUrl ? <img src={event.posterUrl} alt="" loading="lazy" /> : null}
        <span className="home-event-poster-footer">
          <CalendarDays size={15} />
          {readableDate}
        </span>
      </div>
      <div className="home-event-copy">
        <span className="eyebrow">{formatEnum(event.category)}</span>
        <h3>{event.title}</h3>
        <p><MapPin size={14} />{event.venueName || event.address || "Venue to be announced"}</p>
      </div>
    </Link>
  );
}

function HomeEventCoverflow({ events }: { events: EventResponse[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    setActiveIndex((current) => (events.length ? current % events.length : 0));
  }, [events.length]);

  useEffect(() => {
    if (paused || events.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const timer = window.setTimeout(
      () => setActiveIndex((current) => (current + 1) % events.length),
      5000,
    );

    return () => window.clearTimeout(timer);
  }, [activeIndex, events.length, paused]);

  const move = (direction: -1 | 1) => {
    if (events.length < 2) return;
    setActiveIndex((current) => (current + direction + events.length) % events.length);
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const startX = touchStartX.current;
    const endX = event.changedTouches[0]?.clientX;
    touchStartX.current = null;
    setPaused(false);
    if (startX === null || endX === undefined || Math.abs(startX - endX) < 45) return;
    move(startX > endX ? 1 : -1);
  };

  return (
    <div
      className="home-coverflow"
      role="region"
      aria-label="Trending events near you"
      aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          setPaused(false);
        }
      }}
      onTouchStart={(event) => {
        touchStartX.current = event.touches[0]?.clientX ?? null;
        setPaused(true);
      }}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={() => {
        touchStartX.current = null;
        setPaused(false);
      }}
    >
      <div className="home-coverflow-stage">
        {events.map((event, index) => {
          const position =
            index === activeIndex
              ? "active"
              : events.length > 1 && index === (activeIndex + events.length - 1) % events.length
                ? "previous"
                : events.length > 2 && index === (activeIndex + 1) % events.length
                  ? "next"
                  : "hidden";
          const date = new Date(event.startTime);
          const readableDate = Number.isNaN(date.getTime())
            ? "Date to be announced"
            : date.toLocaleDateString(undefined, {
                weekday: "short",
                month: "short",
                day: "numeric",
              });

          return (
            <article
              key={event.id}
              className={`home-coverflow-card is-${position}`}
              aria-hidden={position === "hidden"}
            >
              {event.posterUrl ? (
                <img className="home-coverflow-image" src={event.posterUrl} alt="" />
              ) : (
                <div className="home-coverflow-image home-coverflow-image-empty" />
              )}
              <div className="home-coverflow-shade" />
              {position !== "hidden" && position !== "active" ? (
                <button
                  type="button"
                  className="home-coverflow-activate"
                  aria-label={`Show ${event.title}`}
                  onClick={() => setActiveIndex(index)}
                />
              ) : null}
              <div className="home-coverflow-content">
                <span className="home-coverflow-category">{formatEnum(event.category)}</span>
                <h3>{event.title}</h3>
                <p><CalendarDays size={15} />{readableDate}</p>
                <p><MapPin size={15} />{event.venueName || event.address || "Venue to be announced"}</p>
                {position === "active" ? (
                  <Link className="home-coverflow-view" href={`/events/${event.id}`}>
                    View Event <ArrowRight size={16} />
                  </Link>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
      {events.length > 1 ? (
        <div className="home-coverflow-controls">
          <button type="button" aria-label="Previous trending event" onClick={() => move(-1)}>
            <ChevronLeft size={22} />
          </button>
          <span aria-live="polite">{activeIndex + 1} / {events.length}</span>
          <button type="button" aria-label="Next trending event" onClick={() => move(1)}>
            <ChevronRight size={22} />
          </button>
        </div>
      ) : null}
    </div>
  );
}

function HomeCategoryRail({ category, events }: { category: InterestCategory; events: EventResponse[] }) {
  const railRef = useRef<HTMLDivElement>(null);

  const scroll = (direction: -1 | 1) => {
    const rail = railRef.current;
    if (!rail) return;
    rail.scrollBy({ left: direction * rail.clientWidth * 0.8, behavior: "smooth" });
  };

  return (
    <section className="home-category-section">
      <div className="home-category-heading">
        <h3>{formatEnum(category)}</h3>
        {events.length > 1 ? (
          <div className="home-category-controls">
            <button type="button" aria-label={`Scroll ${formatEnum(category)} events left`} onClick={() => scroll(-1)}>
              <ChevronLeft size={18} />
            </button>
            <button type="button" aria-label={`Scroll ${formatEnum(category)} events right`} onClick={() => scroll(1)}>
              <ChevronRight size={18} />
            </button>
          </div>
        ) : null}
      </div>
      <div className="home-category-rail" ref={railRef} role="region" aria-label={`${formatEnum(category)} events`}>
        {events.map((event) => <HomeEventCard key={event.id} event={event} />)}
      </div>
    </section>
  );
}

export function ExplorePage() {
  const {
    data: events,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["home-approved-events"],
    queryFn: () => eventApi.getEvents(),
  });
  const approvedEvents = (events ?? []).filter(
    (event) => event.status === "APPROVED",
  );
  const trendingEvents = [...approvedEvents].sort((first, second) => {
    const firstStart = new Date(first.startTime).getTime();
    const secondStart = new Date(second.startTime).getTime();
    const firstHasDate = Number.isFinite(firstStart);
    const secondHasDate = Number.isFinite(secondStart);
    if (firstHasDate && secondHasDate) return firstStart - secondStart;
    if (firstHasDate) return -1;
    if (secondHasDate) return 1;
    return 0;
  });
  return (
    <main className="page-shell content-page home-page">
      {isLoading ? (
        <LoadingRows count={3} />
      ) : isError ? (
        <ErrorState retry={() => void refetch()} />
      ) : (
        <>
          <section className="home-rail-section">
            <SectionHeading title="Trending Events Near You" href="/discover" />
            {trendingEvents.length ? (
              <HomeEventCoverflow events={trendingEvents} />
            ) : (
              <div className="home-rail-empty">
                <span>New events are being added around you.</span>
                <Link href="/discover">Explore events <ArrowRight size={15} /></Link>
              </div>
            )}
          </section>
          {trendingEvents.length ? (
            <section className="home-categories">
              <SectionHeading title="Explore by category" href="/discover" />
              {[...new Set(trendingEvents.map((event) => event.category))]
                .sort((first, second) => formatEnum(first).localeCompare(formatEnum(second)))
                .map((category) => (
                  <HomeCategoryRail
                    key={category}
                    category={category}
                    events={trendingEvents.filter((event) => event.category === category)}
                  />
                ))}
            </section>
          ) : null}
        </>
      )}
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* DISCOVER                                                                   */
/* -------------------------------------------------------------------------- */

type EventSubmission = {
  id: string;
  title: string;
  description: string;
  category: string;
  status: string;
  imageUrl: string;
  venueName: string;
  address: string;
  startTime: string;
  endTime: string;
  organizerName: string;
  officialUrl: string;
  ticketUrl: string;
  tags: string[];
  reviewMessage: string;
};

type DiscoverableEvent = {
  id: string;
  title: string;
  description: string;
  category: string;
  status?: string;
  imageUrl: string;
  venueName: string;
  address: string;
  startTime: string;
  endTime: string;
  listedByUsername: string;
  officialUrl: string;
  ticketUrl: string;
  tags: string[];
  createdByUserId?: string;
  attendeeCount: number;
  isMine: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function toDiscoverableEvent(value: unknown, index: number, userId?: string): DiscoverableEvent | null {
  const outer = isRecord(value) ? value : null;
  if (!outer) return null;
  const event = isRecord(outer.event) ? outer.event : outer;
  const review = isRecord(outer.review)
    ? outer.review
    : isRecord(event.review)
      ? event.review
      : null;
  const text = (...keys: string[]) => {
    for (const key of keys) {
      if (typeof event[key] === "string") return event[key] as string;
    }
    return "";
  };
  const id = String(event.id ?? outer.id ?? `event-${index}`);
  const creator = isRecord(event.createdByUser) ? event.createdByUser : null;
  const creatorId =
    event.createdByUserId ??
    event.ownerId ??
    event.organizerId ??
    event.userId ??
    creator?.id;
  const createdByUserId = creatorId == null ? undefined : String(creatorId);
  const location = text("location", "address", "venueName");
  const rawStatus =
    (typeof event.status === "string" && event.status) ||
    (typeof outer.status === "string" && outer.status) ||
    (typeof review?.decision === "string" && review.decision) ||
    "";

  return {
    id,
    title: text("title", "name") || "Untitled event",
    description: text("description"),
    category: text("category") || "Event",
    status: rawStatus,
    imageUrl: text("posterUrl", "imageUrl"),
    venueName: text("venueName") || location,
    address: text("address", "location"),
    startTime: text("startTime", "startsAt"),
    endTime: text("endTime", "endsAt"),
    listedByUsername: text("createdByUserName", "userName", "organizerName")
      .replace(/^@/, "")
      .trim(),
    officialUrl: text("officialUrl"),
    ticketUrl: text("ticketUrl"),
    tags: Array.isArray(event.tags)
      ? event.tags.filter((tag): tag is string => typeof tag === "string")
      : [],
    ...(createdByUserId ? { createdByUserId } : {}),
    attendeeCount:
      typeof event.attendeeCount === "number" && Number.isFinite(event.attendeeCount)
        ? event.attendeeCount
        : 0,
    isMine: Boolean(userId && createdByUserId === userId),
  };
}

function getEventArray(value: unknown): unknown[] | null {
  let current = value;
  const seen = new Set<object>();
  const collectionKeys = [
    "events",
    "approvedEvents",
    "items",
    "content",
    "results",
    "data",
    "result",
  ];

  for (let depth = 0; depth < 5; depth += 1) {
    if (Array.isArray(current)) return current;
    if (!isRecord(current) || seen.has(current)) return null;
    seen.add(current);
    const record = current;

    const key = collectionKeys.find((candidate) => candidate in record);
    if (!key) return null;
    current = record[key];
  }

  if (Array.isArray(current)) return current;
  return null;
}

function isPublicEvent(value: unknown): boolean {
  if (!isRecord(value)) return false;
  const event = isRecord(value.event) ? value.event : value;
  const review = isRecord(value.review)
    ? value.review
    : isRecord(event.review)
      ? event.review
      : null;
  const status =
    (typeof event.status === "string" && event.status) ||
    (typeof value.status === "string" && value.status) ||
    (typeof review?.decision === "string" && review.decision) ||
    "";
  return !status || status.toUpperCase() === "APPROVED";
}

function DiscoverableEventCard({
  event,
  onInterest,
  requestSent,
}: {
  event: DiscoverableEvent;
  onInterest: (eventId: string) => void;
  requestSent: boolean;
}) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const imageUrl =
    event.imageUrl ||
    "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=900&q=80";

  return (
    <>
      <article className="event-card discovery-event-card">
        <button
          type="button"
          className="discovery-event-preview-trigger"
          onClick={() => setPreviewOpen(true)}
          aria-label={`Preview ${event.title}`}
        >
          <div className="event-image-wrap">
            <img src={imageUrl} alt="" className="event-image" />
          </div>
          <div className="event-meta">
            <span>{formatEnum(event.category)}</span>
            <span>{displayEventDate(event.startTime)}</span>
          </div>
          <h3>{event.title}</h3>
          <p className="subtle"><MapPin size={14} />{[event.venueName, event.address].filter(Boolean).join(" · ") || "Location not provided"}</p>
          <span className="subtle">{event.attendeeCount} going</span>
        </button>
      </article>
      {previewOpen && (
        <div className="event-request-overlay" role="presentation" onClick={() => setPreviewOpen(false)}>
          <section
            className="event-request-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`discovery-event-${event.id}-title`}
            onClick={(clickEvent) => clickEvent.stopPropagation()}
          >
            <button type="button" className="event-request-close" aria-label="Close preview" onClick={() => setPreviewOpen(false)}>
              <X size={20} />
            </button>
            <img src={imageUrl} alt="" className="event-request-preview-image" />
            <span className="eyebrow">{formatEnum(event.category)}</span>
            <h2 id={`discovery-event-${event.id}-title`}>{event.title}</h2>
            <p className="subtle"><CalendarDays size={15} />{displayEventDate(event.startTime)}</p>
            {event.endTime && <p className="subtle"><Clock3 size={15} />Ends {displayEventDate(event.endTime)}</p>}
            <p className="subtle"><MapPin size={15} />{[event.venueName, event.address].filter(Boolean).join(" · ") || "Location not provided"}</p>
            {event.listedByUsername && (
              <p className="discovery-event-listed-by">
                <strong>Listed by </strong>
                <Link href={`/profile/${encodeURIComponent(event.listedByUsername)}`}>
                  @{event.listedByUsername}
                </Link>
              </p>
            )}
            {event.description && <p className="event-request-description">{event.description}</p>}
            {event.tags.length > 0 && (
              <div className="tag-row">{event.tags.map((tag) => <span className="tag" key={tag}>{formatEnum(tag)}</span>)}</div>
            )}
            <div className="event-request-links">
              {event.officialUrl && <a href={event.officialUrl} target="_blank" rel="noreferrer">Official event page</a>}
              {event.ticketUrl && <a href={event.ticketUrl} target="_blank" rel="noreferrer">Tickets</a>}
            </div>
            {event.isMine ? (
              <Link
                href={`/buddies/discover?${new URLSearchParams({
                  eventId: event.id,
                  eventTitle: event.title,
                }).toString()}`}
                className="button button-dark discovery-event-action"
              >
                <Sparkles size={15} />Recommend a buddy
              </Link>
            ) : (
              <div className="discovery-event-actions">
                <button
                  type="button"
                  className={`button ${requestSent ? "button-light" : "button-dark"} discovery-event-action`}
                  onClick={() => onInterest(event.id)}
                  disabled={requestSent}
                >
                  {requestSent ? <Check size={15} /> : <Heart size={15} />}
                  {requestSent ? "Request sent" : "I'm interested"}
                </button>
                {event.listedByUsername && (
                  <Link
                    href={`/profile/${encodeURIComponent(event.listedByUsername)}`}
                    className="button button-light discovery-event-action"
                  >
                    View profile
                  </Link>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

function eventSubmissionFrom(value: unknown, index: number): EventSubmission {
  const outer = isRecord(value) ? value : {};
  const event = isRecord(outer.event) ? outer.event : outer;
  const review = isRecord(outer.review)
    ? outer.review
    : isRecord(event.review)
      ? event.review
      : {};
  const text = (key: string) =>
    typeof event[key] === "string" ? event[key] as string : "";

  return {
    id: String(outer.id ?? event.id ?? `request-${index}`),
    title: text("title") || "Untitled event",
    description: text("description"),
    category: text("category") || "Event",
    status:
      (typeof outer.status === "string" ? outer.status : text("status")) ||
      "STATUS_UNAVAILABLE",
    imageUrl: text("posterUrl") || text("imageUrl"),
    venueName: text("venueName"),
    address: text("address") || text("location"),
    startTime: text("startTime") || text("startsAt"),
    endTime: text("endTime") || text("endsAt"),
    organizerName: text("organizerName"),
    officialUrl: text("officialUrl"),
    ticketUrl: text("ticketUrl"),
    tags: Array.isArray(event.tags)
      ? event.tags.filter((tag): tag is string => typeof tag === "string")
      : [],
    reviewMessage:
      typeof review.messageToSubmitter === "string"
        ? review.messageToSubmitter
        : "",
  };
}

function displayEventDate(value: string) {
  if (!value) return "Date not provided";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
}

function getBuddyRecommendationHref(event: Pick<EventSubmission, "id" | "title">) {
  const params = new URLSearchParams({
    eventId: event.id,
    eventTitle: event.title,
  });
  return `/buddies/discover?${params.toString()}`;
}

function EventRequestHistory({
  refreshKey = 0,
  collapsible = false,
  embedded = false,
}: {
  refreshKey?: number;
  collapsible?: boolean;
  embedded?: boolean;
}) {
  const [requests, setRequests] = useState<EventSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState(!collapsible);
  const [preview, setPreview] = useState<EventSubmission | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    eventApi.getMyEvents()
      .then((response) => {
        if (!active) return;
        setRequests(response.map(eventSubmissionFrom));
      })
      .catch((err: unknown) => {
        if (active) {
          setRequests([]);
          if (!(err instanceof ApiError && err.status === 403)) {
            setError(getApiError(err, "Unable to load your event requests."));
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshKey, retryKey]);

  const content = loading ? (
    <LoadingRows count={2} />
  ) : error ? (
    <div className="event-request-error" role="alert">
      <p>{error}</p>
      <button
        className="button button-light"
        type="button"
        onClick={() => setRetryKey((key) => key + 1)}
      >
        Try again
      </button>
    </div>
  ) : requests.length ? (
    <div className="event-request-list">
      {requests.map((request) => (
        <article className="event-request-card" key={request.id}>
          {request.imageUrl ? (
            <img className="event-request-image" src={request.imageUrl} alt="" />
          ) : (
            <div className="event-request-image event-request-image-empty">a.</div>
          )}
          <div className="event-request-copy">
            <div className="event-request-title-row">
              <div>
                <span className="eyebrow">{formatEnum(request.category)}</span>
                <h3>{request.title}</h3>
              </div>
              <span className={`event-request-status status-${request.status.toLowerCase()}`}>
                {formatEnum(request.status)}
              </span>
            </div>
            <p className="subtle">
              <CalendarDays size={14} />
              {displayEventDate(request.startTime)}
            </p>
            <p className="subtle">
              <MapPin size={14} />
              {[request.venueName, request.address].filter(Boolean).join(" · ") || "Location not provided"}
            </p>
            {request.reviewMessage && (
              <p className="event-request-review">{request.reviewMessage}</p>
            )}
            <div className="discovery-event-actions">
              <button
                className="button button-light event-request-preview-button"
                type="button"
                onClick={() => setPreview(request)}
              >
                <Eye size={15} />
                Preview event
              </button>
              {request.status.toUpperCase() === "APPROVED" && (
                <Link
                  href={getBuddyRecommendationHref(request)}
                  className="button button-dark discovery-event-action"
                >
                  <Sparkles size={15} />
                  Recommend a buddy
                </Link>
              )}
            </div>
          </div>
        </article>
      ))}
    </div>
  ) : (
    <EmptyState
      title="No events listed yet"
      text="Events you list will appear here with their review status."
    />
  );

  return (
    <section
      className={`event-request-history${embedded ? " event-request-history-embedded" : " section-block"}`}
      id="my-events"
    >
      {!embedded && (collapsible ? (
        <div className="section-heading">
          <div>
            <h2 className="display">My Events</h2>
            <p className="my-events-caption">
              All your submissions and their current status.
            </p>
          </div>
          <button
            className="text-link event-request-toggle"
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? "Hide my events" : "View my events"}
            <ArrowUpRight size={15} />
          </button>
        </div>
      ) : (
        <SectionHeading title="My Events" />
      ))}
      {expanded && content}

      {preview && (
        <div className="event-request-overlay" role="presentation">
          <section
            className="event-request-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="event-request-preview-title"
          >
            <button
              type="button"
              className="event-request-close"
              aria-label="Close preview"
              onClick={() => setPreview(null)}
            >
              <X size={20} />
            </button>
            {preview.imageUrl && <img src={preview.imageUrl} alt="" className="event-request-preview-image" />}
            <span className={`event-request-status status-${preview.status.toLowerCase()}`}>
              {formatEnum(preview.status)}
            </span>
            <span className="eyebrow">{formatEnum(preview.category)}</span>
            <h2 id="event-request-preview-title">{preview.title}</h2>
            <p className="subtle"><CalendarDays size={15} />{displayEventDate(preview.startTime)}</p>
            {preview.endTime && <p className="subtle"><Clock3 size={15} />Ends {displayEventDate(preview.endTime)}</p>}
            <p className="subtle"><MapPin size={15} />{[preview.venueName, preview.address].filter(Boolean).join(" · ") || "Location not provided"}</p>
            {preview.organizerName && <p><strong>Organizer:</strong> {preview.organizerName}</p>}
            {preview.description && <p className="event-request-description">{preview.description}</p>}
            {preview.tags.length > 0 && (
              <div className="tag-row">{preview.tags.map((tag) => <span className="tag" key={tag}>{formatEnum(tag)}</span>)}</div>
            )}
            {preview.reviewMessage && <p className="event-request-review">{preview.reviewMessage}</p>}
            <div className="event-request-links">
              {preview.officialUrl && <a href={preview.officialUrl} target="_blank" rel="noreferrer">Official event page</a>}
              {preview.ticketUrl && <a href={preview.ticketUrl} target="_blank" rel="noreferrer">Tickets</a>}
            </div>
            {preview.status.toUpperCase() === "APPROVED" && (
              <Link
                href={getBuddyRecommendationHref(preview)}
                className="button button-dark discovery-event-action"
              >
                <Sparkles size={15} />
                Recommend a buddy
              </Link>
            )}
          </section>
        </div>
      )}
    </section>
  );
}

type DiscoverTab = "discover" | "my-events" | "created-by-me";

function formatSubmissionStatusLabel(status: string): string {
  const normalized = status.toUpperCase();
  if (normalized === "PENDING_REVIEW" || normalized === "PENDING") return "Pending";
  if (normalized === "APPROVED") return "Approved";
  if (normalized === "REJECTED") return "Rejected";
  return formatEnum(status);
}

function getParticipationBadgeInfo(status?: ParticipationStatus): {
  label: string;
  tone: "going" | "accepted" | "pending" | "rejected";
} | null {
  if (!status || status === "NONE") return null;
  if (status === "GOING") return { label: "Going", tone: "going" };
  if (status === "ACCEPTED") return { label: "Accepted", tone: "accepted" };
  if (status === "PENDING") return { label: "Pending", tone: "pending" };
  if (status === "REJECTED") return { label: "Rejected", tone: "rejected" };
  return null;
}

function toEventFormInitialValues(event: EventResponse): Partial<EventRequestDTO> {
  return {
    title: event.title ?? "",
    description: event.description ?? "",
    category: toInterestCategory(String(event.category ?? "MUSIC")),
    tags: Array.isArray(event.tags) ? event.tags : [],
    venueName: event.venueName ?? "",
    address: event.address ?? "",
    latitude: typeof event.latitude === "number" ? event.latitude : 0,
    longitude: typeof event.longitude === "number" ? event.longitude : 0,
    startTime: event.startTime ?? "",
    endTime: event.endTime ?? "",
    budget: event.budget ?? null,
    organizerName: event.organizerName ?? "",
    officialUrl: event.officialUrl ?? "",
    ticketUrl: event.ticketUrl ?? "",
    posterUrl: event.posterUrl ?? "",
    supportingInformation: "",
  };
}

export function DiscoverPage() {
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const { user, isAuthenticated } = useAuth();

  const urlParams = new URLSearchParams(window.location.search);
  const initialTabParam = urlParams.get("tab");
  const initialTab: DiscoverTab =
    initialTabParam === "my-events" || urlParams.get("showMyEvents") === "1"
      ? "my-events"
      : initialTabParam === "created-by-me"
        ? "created-by-me"
        : "discover";

  const pendingAction = getDiscoverPendingAction();
  const returningToDiscover = pendingAction?.route === window.location.pathname;
  const requestedCategory = urlParams.get("category")?.toUpperCase();
  const categoryFromUrl: Record<string, string> = {
    MOVIES: "Movies",
    MUSIC: "Music",
    FOOD: "Food",
    SPORTS: "Sports",
    ART: "Art",
    ARTS_AND_CRAFTS: "Art",
    PHOTOGRAPHY: "Art",
    THEATRE: "Art",
    COMEDY: "Comedy",
  };

  const isAdminViewer = isAuthenticated && user?.role === "ADMIN";
  const [activeTab, setActiveTab] = useState<DiscoverTab>(
    isAdminViewer ? "discover" : initialTab,
  );
  const [category, setCategory] = useState(
    returningToDiscover && categories.includes(pendingAction.category)
      ? pendingAction.category
      : requestedCategory
        ? categoryFromUrl[requestedCategory] ??
          categories.find((item) => item.toUpperCase() === requestedCategory) ??
          "Everything"
        : "Everything",
  );
  const [searchQuery, setSearchQuery] = useState(
    () => urlParams.get("search") ?? "",
  );
  const [cityFilter, setCityFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState<EventSource | "">("");
  const [priceFilter, setPriceFilter] = useState<
    "" | "free" | "paid" | "under_500" | "under_1500"
  >("");
  const [sortBy, setSortBy] = useState<EventSortOption>("upcoming");
  const [page, setPage] = useState(0);
  const pageSize = 12;

  const [isCreateOpen, setIsCreateOpen] = useState(
    returningToDiscover && pendingAction.action === "list",
  );
  const [editingEvent, setEditingEvent] = useState<EventResponse | null>(null);

  useEffect(() => {
    if (returningToDiscover) {
      window.sessionStorage.removeItem(DISCOVER_PENDING_ACTION_KEY);
    }
  }, [returningToDiscover]);

  const categoryToApiMap: Record<string, string> = {
    movies: "MOVIES",
    music: "MUSIC",
    food: "FOOD",
    sports: "SPORTS",
    art: "ARTS_AND_CRAFTS",
    comedy: "COMEDY",
  };
  const apiCategoryParam =
    category === "Everything"
      ? undefined
      : categoryToApiMap[category.toLowerCase()] ?? category.toUpperCase();

  const discoverQuery = useDiscoverEvents({
    search: searchQuery.trim() || undefined,
    city: cityFilter.trim() || undefined,
    date: dateFilter || undefined,
    category: apiCategoryParam,
    source: sourceFilter || undefined,
    page,
    size: pageSize,
  });

  const myEventsQuery = useMyEvents(isAuthenticated && activeTab === "my-events");
  const createdByMeQuery = useCreatedByMeEvents(
    isAuthenticated && activeTab === "created-by-me",
  );
  const deleteEventMutation = useDeleteEventMutation();
  const people = useListPeople();

  const rawDiscoverItems = discoverQuery.data?.content ?? [];
  const selectedCategories: Record<string, string[]> = {
    movies: ["MOVIES"],
    music: ["MUSIC"],
    food: ["FOOD"],
    sports: ["SPORTS"],
    art: ["ART", "ARTS_AND_CRAFTS", "PHOTOGRAPHY", "THEATRE"],
    comedy: ["COMEDY"],
  };
  const allowedCategories = selectedCategories[category.toLowerCase()];

  // Apply client-side fallback filtering when backend returns an unfiltered list
  const filteredDiscoverEvents = rawDiscoverItems.filter((event) => {
    if (!isPublicEvent(event)) return false;

    if (allowedCategories) {
      const normalized = String(event.category ?? "")
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "_");
      if (!allowedCategories.includes(normalized)) return false;
    }

    if (sourceFilter && resolveEventSource(event) !== sourceFilter) {
      return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const haystack = [
        event.title,
        event.description,
        event.venueName,
        event.address,
        event.city ?? "",
        ...(event.tags ?? []),
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    if (cityFilter.trim()) {
      const c = cityFilter.trim().toLowerCase();
      const locationText = [event.city ?? "", event.address, event.venueName]
        .join(" ")
        .toLowerCase();
      if (!locationText.includes(c)) return false;
    }

    if (dateFilter) {
      const eventDate = parseEventDate(event.startTime);
      if (eventDate) {
        const yyyyMmDd = eventDate.toISOString().slice(0, 10);
        if (yyyyMmDd !== dateFilter) return false;
      }
    }

    if (priceFilter) {
      const budget = event.budget;
      if (priceFilter === "free" && budget !== 0 && budget !== null && budget !== undefined) {
        return false;
      }
      if (priceFilter === "paid" && (budget === null || budget === undefined || budget <= 0)) {
        return false;
      }
      if (priceFilter === "under_500" && budget !== null && budget !== undefined && budget > 500) {
        return false;
      }
      if (priceFilter === "under_1500" && budget !== null && budget !== undefined && budget > 1500) {
        return false;
      }
    }

    return true;
  }).sort((a, b) => {
    if (sortBy === "popular") {
      return (
        (b.participantCount ?? b.attendeeCount ?? 0) -
        (a.participantCount ?? a.attendeeCount ?? 0)
      );
    }
    if (sortBy === "recent") {
      const aTime = parseEventDate(a.createdAt)?.getTime() ?? 0;
      const bTime = parseEventDate(b.createdAt)?.getTime() ?? 0;
      return bTime - aTime;
    }
    const aTime = parseEventDate(a.startTime)?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const bTime = parseEventDate(b.startTime)?.getTime() ?? Number.MAX_SAFE_INTEGER;
    return aTime - bTime;
  });

  const totalPages = discoverQuery.data?.totalPages ?? 1;
  const paginatedEvents =
    rawDiscoverItems.length > pageSize && totalPages <= 1
      ? filteredDiscoverEvents.slice(page * pageSize, (page + 1) * pageSize)
      : filteredDiscoverEvents;
  const effectiveTotalPages =
    rawDiscoverItems.length > pageSize && totalPages <= 1
      ? Math.max(1, Math.ceil(filteredDiscoverEvents.length / pageSize))
      : totalPages;

  const openCreateModal = () => {
    if (isAuthenticated) {
      setIsCreateOpen(true);
      return;
    }

    const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    window.sessionStorage.setItem(
      DISCOVER_PENDING_ACTION_KEY,
      JSON.stringify({
        action: "list",
        category,
        route: window.location.pathname,
      } satisfies DiscoverPendingAction),
    );
    navigate(`/login?redirect=${encodeURIComponent(returnTo)}`);
  };

  const handleLeaveOrCancelFromMyEvents = async (eventId: number) => {
    try {
      await eventApi.leaveEvent(eventId);
      void qc.invalidateQueries({ queryKey: eventQueryKeys.myEvents });
      void qc.invalidateQueries({ queryKey: eventQueryKeys.all });
    } catch {
      // Handled by query refetch or user retry
    }
  };

  const handleDeleteCreatedEvent = (event: EventResponse) => {
    if (
      !window.confirm(
        `Delete "${event.title}"?\n\nThis will permanently remove the event.`,
      )
    ) {
      return;
    }
    deleteEventMutation.mutate(event.id);
  };

  return (
    <>
      <EventCreateModal
        open={isCreateOpen || Boolean(editingEvent)}
        mode={editingEvent ? "edit" : "create"}
        eventId={editingEvent?.id}
        initialValues={editingEvent ? toEventFormInitialValues(editingEvent) : undefined}
        onClose={() => {
          setIsCreateOpen(false);
          setEditingEvent(null);
        }}
        onSuccess={() => {
          void qc.invalidateQueries({ queryKey: eventQueryKeys.all });
          void qc.invalidateQueries({ queryKey: ["approved-events"] });
          if (!editingEvent && isAuthenticated) {
            setActiveTab("created-by-me");
          }
        }}
      />

      <main className="page-shell content-page">
        {/* Unified Discovery Tabs + Action Row */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 20,
          }}
        >
          {!isAdminViewer ? (
            <div className="discover-tabs" role="tablist" aria-label="Event views" style={{ marginBottom: 0, borderBottom: "none", paddingBottom: 0 }}>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "discover"}
                className={`discover-tab ${activeTab === "discover" ? "active" : ""}`}
                onClick={() => setActiveTab("discover")}
              >
                <Compass size={15} />
                Discover
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "my-events"}
                className={`discover-tab ${activeTab === "my-events" ? "active" : ""}`}
                onClick={() => setActiveTab("my-events")}
              >
                <CalendarDays size={15} />
                My Events
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "created-by-me"}
                className={`discover-tab ${activeTab === "created-by-me" ? "active" : ""}`}
                onClick={() => setActiveTab("created-by-me")}
              >
                <Sparkles size={15} />
                Created by Me
              </button>
            </div>
          ) : (
            <div />
          )}

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {isAdminViewer ? (
              <Link href="/admin/events" className="button button-dark">
                Admin Portal
              </Link>
            ) : (
              <button
                type="button"
                className="button button-dark"
                onClick={openCreateModal}
              >
                <Plus size={16} />
                List an Event
              </button>
            )}
            <Link
              href="/search"
              className="icon-button"
              aria-label="Search"
            >
              <Search />
            </Link>
          </div>
        </div>

        {/* DISCOVER TAB */}
        {activeTab === "discover" && (
          <>
            <div className="discover-filters-bar">
              <label className="discover-filter-input-wrap">
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Search events, venues, tags..."
                  aria-label="Search events"
                />
              </label>

              <label className="discover-filter-input-wrap">
                <MapPin size={16} aria-hidden="true" />
                <input
                  type="text"
                  value={cityFilter}
                  onChange={(e) => {
                    setCityFilter(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Filter by city..."
                  aria-label="Filter by city"
                />
              </label>

              <label className="discover-filter-input-wrap">
                <CalendarDays size={16} aria-hidden="true" />
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => {
                    setDateFilter(e.target.value);
                    setPage(0);
                  }}
                  aria-label="Filter by date"
                />
              </label>

              <label className="discover-filter-input-wrap">
                <select
                  value={sourceFilter}
                  onChange={(e) => {
                    setSourceFilter(e.target.value as EventSource | "");
                    setPage(0);
                  }}
                  aria-label="Filter by source"
                >
                  <option value="">All sources</option>
                  <option value="ADMIN">My Amigo (Official)</option>
                  <option value="USER">Community events</option>
                </select>
              </label>

              <label className="discover-filter-input-wrap">
                <select
                  value={priceFilter}
                  onChange={(e) => {
                    setPriceFilter(
                      e.target.value as "" | "free" | "paid" | "under_500" | "under_1500",
                    );
                    setPage(0);
                  }}
                  aria-label="Filter by price"
                >
                  <option value="">All prices</option>
                  <option value="free">Free</option>
                  <option value="paid">Paid</option>
                  <option value="under_500">Under ₹500</option>
                  <option value="under_1500">Under ₹1,500</option>
                </select>
              </label>

              <label className="discover-filter-input-wrap">
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as EventSortOption);
                    setPage(0);
                  }}
                  aria-label="Sort events"
                >
                  <option value="upcoming">Upcoming</option>
                  <option value="recent">Recently Added</option>
                  <option value="popular">Popular</option>
                </select>
              </label>
            </div>

            <div className="filter-row">
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`filter-chip ${category === c ? "selected" : ""}`}
                  onClick={() => {
                    setCategory(c);
                    setPage(0);
                  }}
                  data-testid={`filter-${c.toLowerCase()}`}
                >
                  {c}
                </button>
              ))}
            </div>

            {discoverQuery.isLoading ? (
              <LoadingRows />
            ) : discoverQuery.isError ? (
              <ErrorState retry={() => void discoverQuery.refetch()} />
            ) : paginatedEvents.length ? (
              <>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {paginatedEvents.map((event) => (
                    <PublicEventCard key={event.id} event={event} />
                  ))}
                </div>

                {effectiveTotalPages > 1 && (
                  <div className="discover-pagination">
                    <button
                      type="button"
                      className="button button-light"
                      disabled={page <= 0}
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                    >
                      <ChevronLeft size={16} />
                      Previous
                    </button>
                    <span>
                      Page {page + 1} of {effectiveTotalPages}
                    </span>
                    <button
                      type="button"
                      className="button button-light"
                      disabled={page + 1 >= effectiveTotalPages}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      Next
                      <ChevronRight size={16} />
                    </button>
                  </div>
                )}
              </>
            ) : (
              <EmptyState
                title="No matching events found"
                text="Try clearing your search or adjusting your filters."
              />
            )}
          </>
        )}

        {/* MY EVENTS TAB */}
        {activeTab === "my-events" && (
          !isAuthenticated ? (
            <EmptyState
              title="Sign in to view your events"
              text="Keep track of events you're going to and pending join requests."
              href={`/login?redirect=${encodeURIComponent("/discover?tab=my-events")}`}
              cta="Sign in"
            />
          ) : myEventsQuery.isLoading ? (
            <LoadingRows />
          ) : myEventsQuery.isError ? (
            <ErrorState retry={() => void myEventsQuery.refetch()} />
          ) : myEventsQuery.data?.length ? (
            <div className="event-request-list">
              {myEventsQuery.data.map((event) => {
                const status = event.participationStatus ?? "GOING";
                const badge = getParticipationBadgeInfo(status);
                const source = resolveEventSource(event);

                return (
                  <article className="event-request-card" key={event.id}>
                    {event.posterUrl ? (
                      <img
                        className="event-request-image"
                        src={event.posterUrl}
                        alt={event.title}
                      />
                    ) : (
                      <div className="event-request-image event-request-image-empty">
                        a.
                      </div>
                    )}
                    <div className="event-request-copy">
                      <div className="event-request-title-row">
                        <div>
                          <span className="eyebrow">
                            {formatEnum(event.category)} ·{" "}
                            {source === "ADMIN" ? "Admin Event" : "Community Event"}
                          </span>
                          <h3>{event.title}</h3>
                        </div>
                        {badge && (
                          <span className={`participation-badge ${badge.tone}`}>
                            {badge.label}
                          </span>
                        )}
                      </div>
                      <p className="subtle">
                        <CalendarDays size={14} />
                        {displayEventDate(event.startTime)}
                      </p>
                      <p className="subtle">
                        <MapPin size={14} />
                        {[event.venueName, event.city ?? event.address]
                          .filter(Boolean)
                          .join(" · ") || "Location not provided"}
                      </p>
                      <div className="discovery-event-actions">
                        <Link
                          href={`/events/${event.id}`}
                          className="button button-dark discovery-event-action"
                        >
                          <Eye size={15} />
                          View Event
                        </Link>
                        {(status === "GOING" ||
                          status === "ACCEPTED" ||
                          status === "PENDING") && (
                          <button
                            type="button"
                            className="button button-light"
                            onClick={() => void handleLeaveOrCancelFromMyEvents(event.id)}
                          >
                            {status === "PENDING" ? "Cancel Request" : "Leave Event"}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <EmptyState
              title="No joined or requested events yet"
              text="Explore upcoming events and mark yourself as Going or request to join."
            />
          )
        )}

        {/* CREATED BY ME TAB */}
        {activeTab === "created-by-me" && (
          !isAuthenticated ? (
            <EmptyState
              title="Sign in to manage your events"
              text="Create events, track approval status, and review join requests."
              href={`/login?redirect=${encodeURIComponent("/discover?tab=created-by-me")}`}
              cta="Sign in"
            />
          ) : createdByMeQuery.isLoading ? (
            <LoadingRows />
          ) : createdByMeQuery.isError ? (
            <ErrorState retry={() => void createdByMeQuery.refetch()} />
          ) : createdByMeQuery.data?.length ? (
            <div className="event-request-list">
              {createdByMeQuery.data.map((event) => {
                const statusStr = String(event.status ?? "PENDING_REVIEW");
                return (
                  <article className="event-request-card" key={event.id}>
                    {event.posterUrl ? (
                      <img
                        className="event-request-image"
                        src={event.posterUrl}
                        alt={event.title}
                      />
                    ) : (
                      <div className="event-request-image event-request-image-empty">
                        a.
                      </div>
                    )}
                    <div className="event-request-copy">
                      <div className="event-request-title-row">
                        <div>
                          <span className="eyebrow">{formatEnum(event.category)}</span>
                          <h3>{event.title}</h3>
                        </div>
                        <span
                          className={`event-request-status status-${statusStr.toLowerCase()}`}
                        >
                          {formatSubmissionStatusLabel(statusStr)}
                        </span>
                      </div>
                      <p className="subtle">
                        <CalendarDays size={14} />
                        {displayEventDate(event.startTime)}
                      </p>
                      <p className="subtle">
                        <MapPin size={14} />
                        {[event.venueName, event.city ?? event.address]
                          .filter(Boolean)
                          .join(" · ") || "Location not provided"}
                      </p>
                      {event.review?.messageToSubmitter && (
                        <p className="event-request-review">
                          {event.review.messageToSubmitter}
                        </p>
                      )}
                      <div className="discovery-event-actions">
                        <Link
                          href={`/events/${event.id}`}
                          className="button button-dark discovery-event-action"
                        >
                          <Eye size={15} />
                          View & Requests
                        </Link>
                        <button
                          type="button"
                          className="button button-light"
                          onClick={() => setEditingEvent(event)}
                        >
                          <Pencil size={15} />
                          Edit
                        </button>
                        <button
                          type="button"
                          className="button button-light"
                          disabled={deleteEventMutation.isPending}
                          onClick={() => handleDeleteCreatedEvent(event)}
                        >
                          <Trash2 size={15} />
                          Delete
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <EmptyState
              title="You haven't created any events yet"
              text="Click List an Event to host your own meetup or event."
            />
          )
        )}

        <section className="section-block people-strip">
          <SectionHeading
            title="Go with someone new"
            href="/buddies/discover"
          />

          {people.isLoading ? (
            <LoadingRows />
          ) : Array.isArray(people.data) && people.data.length ? (
            <div className="people-grid">
              {people.data.slice(0, 3).map((p) => (
                <PersonCard key={p.id} person={p} />
              ))}
            </div>
          ) : null}
        </section>
      </main>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* EVENT                                                                      */
/* -------------------------------------------------------------------------- */

type EventPagePerson = {
  id: string;
  name: string;
  avatarUrl: string;
  location: string;
  distance: string;
  bio: string;
  match: number;
  interests: string[];
};

type EventPageData = {
  event: {
    id: string;
    title: string;
    category: string;
    startsAt: string;
    location: string;
    imageUrl: string;
    description: string;
    attendeeCount: number;
    lookingForCompany: number;
    isFeatured: boolean;
    source: EventSource;
    createdByUserId?: string;
    createdByUserName?: string;
    creatorName?: string;
    creatorAvatarUrl?: string;
    creatorBio?: string;
    participationStatus: ParticipationStatus;
  };
  participants: EventParticipantDTO[];
  interestedPeople: EventPagePerson[];
  fields: {
    address?: string;
    venueName?: string;
    tags: string[];
    organizerName?: string;
    officialUrl?: string;
    ticketUrl?: string;
    posterUrl?: string;
    startTime?: string;
    endTime?: string;
    budget?: number | null;
    latitude?: number;
    longitude?: number;
    review?: {
      decision?: string;
      messageToSubmitter?: string | null;
      reviewedAt?: string | null;
    } | null;
    status?: string;
  };
};

function normalizeEventPageData(
  value: unknown,
  fallbackId: string,
): EventPageData | null {
  if (!isRecord(value)) {
    return null;
  }

  const rawEvent = isRecord(value.event) ? value.event : value;
  const text = (...candidates: unknown[]) =>
    candidates.find((candidate): candidate is string =>
      typeof candidate === "string",
    ) ?? "";
  const number = (...candidates: unknown[]) =>
    candidates.find((candidate): candidate is number =>
      typeof candidate === "number" && Number.isFinite(candidate),
    );
  const rawReview = isRecord(rawEvent.review) ? rawEvent.review : null;
  const people = Array.isArray(value.interestedPeople)
    ? value.interestedPeople.flatMap((person, index) => {
        if (!isRecord(person)) {
          return [];
        }

        return [{
          id: text(person.id, `person-${index}`),
          name: text(person.name, person.userName, person.firstName, "Member"),
          avatarUrl: text(person.avatarUrl, person.profileImageUrl),
          location: text(person.location),
          distance: text(person.distance),
          bio: text(person.bio),
          match: number(person.match) ?? 0,
          interests: Array.isArray(person.interests)
            ? person.interests.filter(
                (interest): interest is string =>
                  typeof interest === "string",
              )
            : [],
        }];
      })
    : [];

  const rawCreator = isRecord(rawEvent.creator) ? rawEvent.creator : null;
  const rawParticipants = Array.isArray(rawEvent.participants)
    ? rawEvent.participants
    : Array.isArray(value.participants)
      ? value.participants
      : [];
  const participants: EventParticipantDTO[] = rawParticipants.flatMap((p) => {
    if (!isRecord(p)) return [];
    return [{
      userId: typeof p.userId === "number" || typeof p.userId === "string" ? p.userId : String(p.id ?? ""),
      userName: text(p.userName, p.name, "member"),
      firstName: typeof p.firstName === "string" ? p.firstName : null,
      lastName: typeof p.lastName === "string" ? p.lastName : null,
      profileImageUrl: typeof p.profileImageUrl === "string" ? p.profileImageUrl : typeof p.avatarUrl === "string" ? p.avatarUrl : null,
      bio: typeof p.bio === "string" ? p.bio : null,
      joinedAt: typeof p.joinedAt === "string" ? p.joinedAt : undefined,
    }];
  });

  const resolvedSource = resolveEventSource({
    source: rawEvent.source === "ADMIN" || rawEvent.source === "USER" ? rawEvent.source : undefined,
    sourceType: rawEvent.sourceType === "ADMIN" || rawEvent.sourceType === "USER" ? rawEvent.sourceType : undefined,
    createdByRole: typeof rawEvent.createdByRole === "string" ? rawEvent.createdByRole : undefined,
  });

  const rawParticipationStatus = text(rawEvent.participationStatus, value.participationStatus).toUpperCase();
  const participationStatus: ParticipationStatus =
    rawParticipationStatus === "GOING" ||
    rawParticipationStatus === "PENDING" ||
    rawParticipationStatus === "ACCEPTED" ||
    rawParticipationStatus === "REJECTED"
      ? rawParticipationStatus
      : rawEvent.isGoing === true
        ? "GOING"
        : "NONE";

  const createdByUserId =
    rawEvent.createdByUserId !== undefined && rawEvent.createdByUserId !== null
      ? String(rawEvent.createdByUserId)
      : rawCreator?.id !== undefined && rawCreator?.id !== null
        ? String(rawCreator.id)
        : undefined;
  const createdByUserName = text(rawEvent.createdByUserName, rawCreator?.userName) || undefined;
  const creatorName =
    rawCreator
      ? `${text(rawCreator.firstName)} ${text(rawCreator.lastName)}`.trim() || createdByUserName
      : createdByUserName;

  return {
    event: {
      id: text(rawEvent.id, fallbackId) || fallbackId,
      title: text(rawEvent.title, "Event"),
      category: text(rawEvent.category, "Event"),
      startsAt: text(rawEvent.startsAt, rawEvent.startTime),
      location: text(rawEvent.location, rawEvent.address, rawEvent.venueName),
      imageUrl: text(rawEvent.imageUrl, rawEvent.posterUrl),
      description: text(rawEvent.description),
      attendeeCount: number(rawEvent.participantCount, rawEvent.attendeeCount) ?? participants.length,
      lookingForCompany: number(rawEvent.lookingForCompany) ?? 0,
      isFeatured: rawEvent.isFeatured === true,
      source: resolvedSource,
      createdByUserId,
      createdByUserName,
      creatorName,
      creatorAvatarUrl: rawCreator && typeof rawCreator.profileImageUrl === "string" ? rawCreator.profileImageUrl : undefined,
      creatorBio: rawCreator && typeof rawCreator.bio === "string" ? rawCreator.bio : undefined,
      participationStatus,
    },
    participants,
    interestedPeople: people,
    fields: {
      address: text(rawEvent.address) || undefined,
      venueName: text(rawEvent.venueName) || undefined,
      tags: Array.isArray(rawEvent.tags)
        ? rawEvent.tags.filter((tag): tag is string => typeof tag === "string")
        : [],
      organizerName: text(rawEvent.organizerName) || undefined,
      officialUrl: text(rawEvent.officialUrl) || undefined,
      ticketUrl: text(rawEvent.ticketUrl) || undefined,
      posterUrl: text(rawEvent.posterUrl) || undefined,
      startTime: text(rawEvent.startTime, rawEvent.startsAt) || undefined,
      endTime: text(rawEvent.endTime) || undefined,
      budget: number(rawEvent.budget) ?? null,
      latitude: number(rawEvent.latitude),
      longitude: number(rawEvent.longitude),
      review: rawReview
        ? {
            decision: text(rawReview.decision) || undefined,
            messageToSubmitter:
              typeof rawReview.messageToSubmitter === "string"
                ? rawReview.messageToSubmitter
                : null,
            reviewedAt:
              typeof rawReview.reviewedAt === "string"
                ? rawReview.reviewedAt
                : null,
          }
        : null,
      status: text(rawEvent.status) || undefined,
    },
  };
}

export function EventPage() {
  const { eventId = "" } = useParams<{ eventId: string }>();
  const [, navigate] = useLocation();
  const { user, isAuthenticated } = useAuth();

  const query = useQuery({
    queryKey: ["/api/events", eventId],
    enabled: Boolean(eventId),
    queryFn: async () => {
      try {
        return await eventApi.getEvent(eventId);
      } catch (error) {
        if (
          !(error instanceof ApiError) ||
          ![401, 403, 404].includes(error.status)
        ) {
          throw error;
        }

        const publicEvents = await eventApi.getEvents();
        const publicEvent = publicEvents.find(
          (candidate) => String(candidate.id) === eventId,
        );
        if (publicEvent) {
          return publicEvent;
        }

        throw error;
      }
    },
  });
  const connect = useCreateConnection();
  const qc = useQueryClient();
  const joinMutation = useJoinEventMutation(eventId);
  const leaveMutation = useLeaveEventMutation(eventId);
  const sendRequestMutation = useSendJoinRequestMutation(eventId);
  const deleteEventMutation = useDeleteEventMutation();
  const participantsQuery = useEventParticipants(eventId, Boolean(eventId));

  const [invited, setInvited] = useState<string[]>([]);
  const [editOpen, setEditOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [requestNote, setRequestNote] = useState("");

  const detail = query.data
    ? normalizeEventPageData(query.data, eventId)
    : null;
  const creatorUsernameForLookup =
    detail && detail.event.source !== "ADMIN" && detail.event.createdByUserName
      ? detail.event.createdByUserName
      : null;
  const creatorProfileQuery = usePublicProfileByUsername(creatorUsernameForLookup);
  const creatorFullName = creatorProfileQuery.data
    ? `${creatorProfileQuery.data.firstName ?? ""} ${creatorProfileQuery.data.lastName ?? ""}`.trim()
    : "";
  const creatorAvatarFromProfile = creatorProfileQuery.data?.profileImageUrl || undefined;
  const isAdminViewer = Boolean(isAuthenticated && user?.role === "ADMIN");

  const resolvedParticipation: ParticipationStatus = useMemo(() => {
    const raw = detail?.event.participationStatus ?? "NONE";
    if (raw !== "NONE") return raw;
    if (!isAuthenticated || !user) return "NONE";
    const list = Array.isArray(participantsQuery.data)
      ? participantsQuery.data
      : [];
    const match = list.find(
      (p) =>
        (user.id && String(p.userId) === String(user.id)) ||
        (user.userName &&
          p.userName?.toLowerCase() === user.userName.toLowerCase()),
    );
    if (!match) return "NONE";
    const pStatus = (
      match.participationStatus ??
      match.registrationStatus ??
      "GOING"
    )
      .toString()
      .trim()
      .toUpperCase();
    if (pStatus === "PENDING") return "PENDING";
    if (pStatus === "REJECTED") return "REJECTED";
    if (pStatus === "ACCEPTED") return "ACCEPTED";
    if (pStatus === "GOING" || pStatus === "CONFIRMED") return "GOING";
    return "GOING";
  }, [detail?.event.participationStatus, isAuthenticated, user, participantsQuery.data]);

  useEffect(() => {
    if (!isAuthenticated || isAdminViewer || !eventId || !detail) return;
    const key = `amigo:event-pending-action:${eventId}`;
    const pending = window.sessionStorage.getItem(key);
    if (!pending) return;
    window.sessionStorage.removeItem(key);
    if (resolvedParticipation !== "NONE") return;
    if (pending === "join") {
      joinMutation.mutate(undefined, { onSuccess: () => void query.refetch() });
    } else if (pending === "request") {
      sendRequestMutation.mutate("", { onSuccess: () => void query.refetch() });
    }
  }, [isAuthenticated, isAdminViewer, eventId, detail, resolvedParticipation]);

  if (query.isLoading) {
    return (
      <main className="page-shell content-page">
        <LoadingRows />
      </main>
    );
  }

  if (query.isError || !detail) {
    const errStatus =
      query.error instanceof ApiError ? query.error.status : undefined;
    const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;

    return (
      <main className="page-shell content-page narrow-page">
        <Link className="back-link" href="/events">
          ← Events
        </Link>
        {errStatus === 401 ? (
          <EmptyState
            title="Sign in to view this event"
            text="Please log in to view this event's details."
            href={`/login?redirect=${encodeURIComponent(returnTo)}`}
            cta="Log in"
          />
        ) : errStatus === 403 ? (
          <EmptyState
            title="Access restricted"
            text="You do not have permission to view this event."
            href="/events"
            cta="Browse Events"
          />
        ) : errStatus === 404 ? (
          <EmptyState
            title="Event not found"
            text="This event may have been removed or is not publicly available."
            href="/events"
            cta="Browse Events"
          />
        ) : (
          <>
            <ErrorState retry={() => void query.refetch()} />
            {query.error instanceof Error && (
              <p className="subtle" style={{ textAlign: "center", marginTop: 10 }}>
                {query.error.message}
              </p>
            )}
          </>
        )}
      </main>
    );
  }

  const event = detail.event;
  const detailsFromApi = detail.fields;

  const eventFormValues: Partial<EventRequestDTO> = {
    title: event.title ?? "",
    description: event.description ?? "",
    category: toInterestCategory((event.category ?? "MUSIC").toString()),
    tags: detailsFromApi.tags,
    venueName: detailsFromApi.venueName ?? event.location ?? "",
    address: detailsFromApi.address ?? event.location ?? "",
    latitude: detailsFromApi.latitude ?? 0,
    longitude: detailsFromApi.longitude ?? 0,
    startTime: detailsFromApi.startTime ?? event.startsAt,
    endTime: detailsFromApi.endTime ?? event.startsAt,
    budget: detailsFromApi.budget ?? null,
    organizerName: detailsFromApi.organizerName ?? "",
    officialUrl: detailsFromApi.officialUrl ?? "",
    ticketUrl: detailsFromApi.ticketUrl ?? "",
    posterUrl: detailsFromApi.posterUrl ?? event.imageUrl ?? "",
    supportingInformation: "",
  };

  const invite = (personId: string) =>
    connect.mutate(
      {
        data: {
          personId,
          eventId,
          message: `Want to go to ${
            event.title || "this event"
          } together?`,
        },
      },
      {
        onSuccess: () => {
          setInvited((current) =>
            current.includes(personId)
              ? current
              : [...current, personId],
          );

          void qc.invalidateQueries({
            queryKey: getGetBuddiesQueryKey(),
          });
        },
      },
    );

  const handleDeleteEvent = () => {
    if (!window.confirm("Delete Event?\n\nAre you sure you want to delete this event? This cannot be undone.")) {
      return;
    }

    deleteEventMutation.mutate(event.id, {
      onSuccess: () => {
        navigate("/discover");
      },
      onError: (err) => {
        setNotice(
          err instanceof Error ? err.message : "We couldn't delete this event.",
        );
      },
    });
  };

  const isCreator = Boolean(
    !isAdminViewer &&
      isAuthenticated &&
      user &&
      ((event.createdByUserId && String(user.id) === String(event.createdByUserId)) ||
        (event.createdByUserName && user.userName === event.createdByUserName)),
  );
  const isAdminEvent = event.source === "ADMIN";
  const rawCapacity = (detailsFromApi as Record<string, unknown>).capacity;
  const capacity =
    typeof rawCapacity === "number" && rawCapacity > 0 ? rawCapacity : null;
  const confirmedMembers = event.attendeeCount;
  const availableSlots =
    capacity !== null ? Math.max(0, capacity - confirmedMembers) : null;
  const isCapacityFull =
    capacity !== null && confirmedMembers >= capacity;
  const participation = resolvedParticipation;
  const isMutatingParticipation =
    joinMutation.isPending ||
    leaveMutation.isPending ||
    sendRequestMutation.isPending;

  const requireAuthForAction = (pendingActionType?: "join" | "request") => {
    if (pendingActionType && eventId) {
      window.sessionStorage.setItem(
        `amigo:event-pending-action:${eventId}`,
        pendingActionType,
      );
    }
    const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    navigate(`/login?redirect=${encodeURIComponent(returnTo)}`);
  };

  const handleJoinClick = () => {
    if (isAdminViewer || isMutatingParticipation) return;
    if (!isAuthenticated) {
      requireAuthForAction("join");
      return;
    }
    if (participation === "GOING" || participation === "ACCEPTED" || participation === "PENDING") {
      return;
    }
    joinMutation.mutate(undefined, {
      onSuccess: () => void query.refetch(),
    });
  };

  const handleSendJoinRequest = () => {
    if (isAdminViewer || isMutatingParticipation || isCapacityFull) return;
    if (!isAuthenticated) {
      requireAuthForAction("request");
      return;
    }
    if (participation === "PENDING" || participation === "GOING" || participation === "ACCEPTED") {
      return;
    }
    sendRequestMutation.mutate(requestNote, {
      onSuccess: () => {
        setRequestNote("");
        void query.refetch();
      },
    });
  };

  const handleLeaveOrCancel = () => {
    if (isAdminViewer) return;
    if (!isAuthenticated) {
      requireAuthForAction();
      return;
    }
    leaveMutation.mutate(undefined, {
      onSuccess: () => void query.refetch(),
    });
  };

  const imageUrl = event.imageUrl || "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=80";
  const eventDate = new Date(event.startsAt);
  const formatWhen = Number.isNaN(eventDate.getTime())
    ? "Date TBD"
    : eventDate.toLocaleString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });

  return (
    <>
      <EventCreateModal
        open={editOpen}
        mode="edit"
        eventId={event.id}
        initialValues={eventFormValues}
        onClose={() => setEditOpen(false)}
        onSuccess={() => {
          setNotice("Event updated successfully.");
          void query.refetch();
        }}
      />

      <main className="page-shell content-page">
        <Link className="back-link" href="/discover">
          ← Discover
        </Link>

        {notice && (
          <div
            style={{
              marginBottom: 20,
              padding: "12px 14px",
              borderRadius: 12,
              background: notice.toLowerCase().includes("cancel") || notice.toLowerCase().includes("updated") ? "#edfdf4" : "#f3f1ee",
              color: "#2d2b2a",
              border: "1px solid rgba(0,0,0,0.06)",
            }}
          >
            {notice}
          </div>
        )}

        <div className="event-detail-hero">
          <img src={imageUrl} alt={event.title} />

          <div className="event-detail-copy">
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span className="eyebrow">
                {formatEnum(event.category)} · {formatWhen}
              </span>
              <span className={`event-source-badge ${isAdminEvent ? "admin" : "user"}`}>
                {isAdminEvent ? "My Amigo" : "Community Event"}
              </span>
            </div>

            <h1 className="display">{event.title}</h1>

            <p className="subtle">
              <MapPin size={16} />
              {event.location}
            </p>

            <p>{event.description}</p>

            <div className="event-count">
              {confirmedMembers} confirmed
              {capacity !== null && (
                <>
                  {" "}
                  <span>·</span>{" "}
                  {isCapacityFull
                    ? `Full (${confirmedMembers}/${capacity})`
                    : `${availableSlots} ${availableSlots === 1 ? "slot" : "slots"} left (${confirmedMembers}/${capacity})`}
                </>
              )}
              {event.lookingForCompany > 0 && (
                <>
                  {" "}
                  <span>·</span> {event.lookingForCompany} open to meeting people
                </>
              )}
            </div>

            {/* Participation & Creator Actions */}
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 18 }}>
              {isAdminViewer ? (
                <Link href="/admin/events" className="button button-light">
                  Manage in Admin Portal
                  <ArrowRight size={16} />
                </Link>
              ) : (
                <>
                  {!isCreator && isAdminEvent && (
                    participation === "GOING" || participation === "ACCEPTED" ? (
                      <>
                        <button
                          type="button"
                          className="button button-light"
                          disabled
                          style={{
                            background: "#edfdf4",
                            color: "#16a34a",
                            borderColor: "rgba(22, 163, 74, 0.25)",
                            cursor: "default",
                          }}
                        >
                          <Check size={14} /> You&apos;re Going ✓
                        </button>
                        <button
                          type="button"
                          className="button button-light"
                          disabled={isMutatingParticipation}
                          onClick={handleLeaveOrCancel}
                        >
                          {leaveMutation.isPending ? (
                            <><Loader2 size={14} className="animate-spin" /> Leaving…</>
                          ) : (
                            "Leave Event"
                          )}
                        </button>
                      </>
                    ) : participation === "PENDING" ? (
                      <>
                        <button
                          type="button"
                          className="button button-light"
                          disabled
                          style={{
                            background: "#fff7ed",
                            color: "#c2410c",
                            borderColor: "rgba(194, 65, 12, 0.25)",
                            cursor: "default",
                          }}
                        >
                          <Clock3 size={14} /> Request Pending
                        </button>
                        <button
                          type="button"
                          className="button button-light"
                          disabled={isMutatingParticipation}
                          onClick={handleLeaveOrCancel}
                        >
                          {leaveMutation.isPending ? (
                            <><Loader2 size={14} className="animate-spin" /> Cancelling…</>
                          ) : (
                            "Cancel Request"
                          )}
                        </button>
                      </>
                    ) : isCapacityFull ? (
                      <span className="participation-badge rejected">
                        Event Full ({confirmedMembers}/{capacity})
                      </span>
                    ) : participation === "REJECTED" ? (
                      <>
                        <span className="participation-badge rejected">
                          <X size={14} /> Request Rejected
                        </span>
                        <button
                          type="button"
                          className="button button-light"
                          disabled={isMutatingParticipation}
                          onClick={handleJoinClick}
                        >
                          {joinMutation.isPending ? (
                            <><Loader2 size={14} className="animate-spin" /> Requesting…</>
                          ) : (
                            "Request Again"
                          )}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="button button-dark"
                        disabled={isMutatingParticipation}
                        onClick={handleJoinClick}
                      >
                        {joinMutation.isPending ? (
                          <><Loader2 size={14} className="animate-spin" /> Joining…</>
                        ) : (
                          "Mark as Going"
                        )}
                      </button>
                    )
                  )}

                  {!isCreator && !isAdminEvent && (
                    participation === "PENDING" ? (
                      <>
                        <button
                          type="button"
                          className="button button-light"
                          disabled
                          style={{
                            background: "#fff7ed",
                            color: "#c2410c",
                            borderColor: "rgba(194, 65, 12, 0.25)",
                            cursor: "default",
                          }}
                        >
                          <Clock3 size={14} /> Request Pending
                        </button>
                        <button
                          type="button"
                          className="button button-light"
                          disabled={isMutatingParticipation}
                          onClick={handleLeaveOrCancel}
                        >
                          {leaveMutation.isPending ? (
                            <><Loader2 size={14} className="animate-spin" /> Cancelling…</>
                          ) : (
                            "Cancel Request"
                          )}
                        </button>
                      </>
                    ) : participation === "ACCEPTED" || participation === "GOING" ? (
                      <>
                        <button
                          type="button"
                          className="button button-light"
                          disabled
                          style={{
                            background: "#edfdf4",
                            color: "#16a34a",
                            borderColor: "rgba(22, 163, 74, 0.25)",
                            cursor: "default",
                          }}
                        >
                          <Check size={14} /> You&apos;re Going ✓
                        </button>
                        <button
                          type="button"
                          className="button button-light"
                          disabled={isMutatingParticipation}
                          onClick={handleLeaveOrCancel}
                        >
                          {leaveMutation.isPending ? (
                            <><Loader2 size={14} className="animate-spin" /> Leaving…</>
                          ) : (
                            "Leave Event"
                          )}
                        </button>
                      </>
                    ) : isCapacityFull ? (
                      <span className="participation-badge rejected">
                        Event Full ({confirmedMembers}/{capacity})
                      </span>
                    ) : participation === "REJECTED" ? (
                      <>
                        <span className="participation-badge rejected">
                          <X size={14} /> Request Rejected
                        </span>
                        <button
                          type="button"
                          className="button button-light"
                          disabled={isMutatingParticipation}
                          onClick={handleSendJoinRequest}
                        >
                          {sendRequestMutation.isPending ? (
                            <><Loader2 size={14} className="animate-spin" /> Sending…</>
                          ) : (
                            "Request Again"
                          )}
                        </button>
                      </>
                    ) : (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                        {isAuthenticated && (
                          <input
                            type="text"
                            value={requestNote}
                            onChange={(e) => setRequestNote(e.target.value)}
                            placeholder="Optional intro note..."
                            aria-label="Optional note for join request"
                            style={{
                              padding: "9px 12px",
                              borderRadius: 999,
                              border: "1px solid rgba(0,0,0,0.12)",
                              fontSize: "0.86rem",
                              minWidth: 190,
                            }}
                          />
                        )}
                        <button
                          type="button"
                          className="button button-dark"
                          disabled={isMutatingParticipation}
                          onClick={handleSendJoinRequest}
                        >
                          <Send size={15} />
                          {sendRequestMutation.isPending ? "Sending…" : "Request to Join"}
                        </button>
                      </div>
                    )
                  )}

                  {isCreator && !isCapacityFull && (
                    <Link
                      href={`/buddies/discover?${new URLSearchParams({ eventId: event.id, eventTitle: event.title }).toString()}`}
                      className="button button-light"
                    >
                      <Users size={16} />
                      Find My Buddies
                    </Link>
                  )}
                  <Link
                    href={`/events/${encodeURIComponent(String(event.id))}/plan`}
                    className="button button-light"
                  >
                    Make a plan around it
                    <ArrowRight size={16} />
                  </Link>

                  {isCreator && (
                    <>
                      <button type="button" className="button button-light" onClick={() => setEditOpen(true)}>
                        <Pencil size={15} /> Edit Event
                      </button>
                      <button
                        type="button"
                        className="button button-light"
                        disabled={deleteEventMutation.isPending}
                        onClick={handleDeleteEvent}
                      >
                        <Trash2 size={15} />
                        {deleteEventMutation.isPending ? "Deleting…" : "Delete Event"}
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Creator / Organizer profile */}
        {isAdminEvent ? (
          <section className="section-block">
            <SectionHeading title="Hosted by" />
            <div className="event-participant-card" style={{ maxWidth: 420 }}>
              <span
                style={{
                  width: 44,
                  height: 44,
                  minWidth: 44,
                  minHeight: 44,
                  borderRadius: "50%",
                  background: "#181715",
                  color: "#ff6545",
                  border: "2px solid rgba(255, 101, 69, 0.25)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
                aria-hidden="true"
              >
                <ShieldCheck size={20} />
              </span>
              <div>
                <strong style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  My Amigo
                  <Check size={14} style={{ color: "#ff6545" }} aria-label="Verified official organizer" />
                </strong>
                <span>Official Amigo Event</span>
              </div>
            </div>
          </section>
        ) : (event.creatorName || event.createdByUserName) ? (
          <section className="section-block">
            <SectionHeading title="Hosted by" />
            <Link
              href={
                event.createdByUserName
                  ? `/profile/${encodeURIComponent(event.createdByUserName)}`
                  : "/discover"
              }
              className="event-participant-card"
              style={{ maxWidth: 420 }}
            >
              <Avatar
                person={{
                  id: event.createdByUserId,
                  name: creatorFullName || event.creatorName || event.createdByUserName || "Host",
                  profileImageUrl: creatorAvatarFromProfile || event.creatorAvatarUrl,
                }}
              />
              <div>
                <strong>{creatorFullName || event.creatorName || event.createdByUserName}</strong>
                {event.createdByUserName && <span>@{event.createdByUserName}</span>}
                {event.creatorBio && <span>{event.creatorBio}</span>}
              </div>
            </Link>
          </section>
        ) : null}

        {/* Creator Join Requests Manager */}
        {isCreator && !isAdminEvent && (
          <section className="section-block">
            <SectionHeading title="Manage Join Requests" />
            <EventJoinRequestsManager
              eventId={event.id}
              isCapacityFull={isCapacityFull}
              availableSlots={availableSlots}
            />
          </section>
        )}

        {/* Participant Discovery & Approved Attendees */}
        <ParticipantDiscoverySection
          eventId={event.id}
          eventTitle={event.title}
          eventCity={detailsFromApi.address ?? event.location}
          eventTags={detailsFromApi.tags}
          initialParticipants={detail.participants}
          isCapacityFull={isCapacityFull}
        />

        <section className="section-block">
          <SectionHeading title="Event details" />

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 18 }}>
            <div className="clan-card" style={{ padding: 18 }}>
              <div className="eyebrow">Venue</div>
              <h3 style={{ marginTop: 8 }}>{detailsFromApi.venueName ?? event.location}</h3>
              <p>{detailsFromApi.address ?? event.location}</p>
            </div>

            <div className="clan-card" style={{ padding: 18 }}>
              <div className="eyebrow">Date & time</div>
              <h3 style={{ marginTop: 8 }}>{formatWhen}</h3>
              <p>{detailsFromApi.startTime ? new Date(detailsFromApi.startTime).toLocaleString() : "Time TBD"}</p>
            </div>

            <div className="clan-card" style={{ padding: 18 }}>
              <div className="eyebrow">Organizer</div>
              <h3 style={{ marginTop: 8 }}>
                {isAdminEvent
                  ? "My Amigo"
                  : detailsFromApi.organizerName ||
                    event.creatorName ||
                    event.createdByUserName ||
                    "Community host"}
              </h3>
              <p>{detailsFromApi.budget !== null && detailsFromApi.budget !== undefined ? `Budget: ₹${detailsFromApi.budget}` : "Budget not listed"}</p>
            </div>

            <div className="clan-card" style={{ padding: 18 }}>
              <div className="eyebrow">Status</div>
              <h3 style={{ marginTop: 8 }}>{(detailsFromApi.status ?? "APPROVED").toUpperCase()}</h3>
              <p>{detailsFromApi.tags?.length ? detailsFromApi.tags.join(" • ") : "No tags"}</p>
            </div>
          </div>
        </section>

        {(detailsFromApi.officialUrl || detailsFromApi.ticketUrl || detailsFromApi.posterUrl) && (
          <section className="section-block">
            <SectionHeading title="Tickets & links" />
            <div className="tag-row">
              {detailsFromApi.officialUrl && (
                <a href={detailsFromApi.officialUrl} target="_blank" rel="noreferrer" className="button button-light">
                  Official site
                </a>
              )}
              {detailsFromApi.ticketUrl && (
                <a href={detailsFromApi.ticketUrl} target="_blank" rel="noreferrer" className="button button-light">
                  Ticket URL
                </a>
              )}
              {detailsFromApi.posterUrl && (
                <a href={detailsFromApi.posterUrl} target="_blank" rel="noreferrer" className="button button-light">
                  Poster URL
                </a>
              )}
            </div>
          </section>
        )}

        {detailsFromApi.review && detailsFromApi.review.decision ? (
          <section className="section-block">
            <SectionHeading title="Review" />
            <div className="clan-card" style={{ padding: 18 }}>
              <div className="eyebrow">{detailsFromApi.review.decision}</div>
              <h3 style={{ marginTop: 8 }}>{detailsFromApi.review.decision}</h3>
              <p>{detailsFromApi.review.messageToSubmitter || "No feedback provided."}</p>
              {detailsFromApi.review.reviewedAt && (
                <p>Reviewed on: {new Date(detailsFromApi.review.reviewedAt).toLocaleDateString()}</p>
              )}
            </div>
          </section>
        ) : null}

        <section className="section-block">
          <SectionHeading title="People going who'd be fun to meet" />

          {detail.interestedPeople?.length ? (
            <div className="people-grid">
              {detail.interestedPeople.map((p) => (
                <PersonCard
                  key={p.id}
                  person={p}
                  action={
                    !isAdminViewer ? (
                      <Button
                        onClick={() => invite(p.id)}
                        disabled={connect.isPending || invited.includes(p.id)}
                      >
                        {invited.includes(p.id)
                          ? "Invite sent"
                          : connect.isPending
                            ? "Sending…"
                            : "Invite to go together"}
                      </Button>
                    ) : undefined
                  }
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title="Be the first to find a plus-one"
              text="Connect with people who share your plans."
            />
          )}
        </section>
      </main>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* RECOMMENDED BUDDIES                                                        */
/* -------------------------------------------------------------------------- */

type BuddyQuestionnaireFlow =
  | "pending"
  | "sign-in"
  | "event-specific"
  | "ready"
  | "recommendations"
  | "error";

type EventPreferenceResponse = {
  answers?: Record<string, string>;
  weights?: Record<string, number>;
  effectiveWeights?: Record<string, number>;
  systemDefault?: boolean;
};

type EventBuddyRecommendation = {
  rank: number;
  userId: number | string;
  userName: string;
  firstName?: string | null;
  score: number | null;
  distance: string | null;
  sharedInterests: string[];
};

type BuddyRecommendationsResponse = {
  eventId: number;
  weightsUsed: Record<string, number>;
  buddies: EventBuddyRecommendation[];
};

async function loadEventSpecificQuestions(): Promise<BuddyQuestion[]> {
  return loadQuestionnaireQuestions(
    "/api/match/questionnaire/event-specific",
  );
}

function getEventWeights(
  response: EventPreferenceResponse,
): Record<string, number> | null {
  const weights = response.weights ?? response.effectiveWeights;
  if (!weights || !Object.values(weights).every((weight) => typeof weight === "number")) {
    return null;
  }
  return weights;
}

function getBrowserCoordinates(): Promise<{
  originLatitude: number;
  originLongitude: number;
} | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({
          originLatitude: coords.latitude,
          originLongitude: coords.longitude,
        }),
      () => resolve(null),
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 5_000 },
    );
  });
}

export function RecommendedBuddiesPage() {
  const buddiesQuery = useGetBuddies();
  const { user, isLoading: isAuthLoading } = useAuth();
  const connection = useCreateConnection();
  const qc = useQueryClient();
  const [sentIds, setSentIds] = useState<string[]>([]);
  const [discoverSearch, setDiscoverSearch] = useState("");
  const [discoverCity, setDiscoverCity] = useState("");
  const [discoverPage, setDiscoverPage] = useState(0);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [questionnaireFlow, setQuestionnaireFlow] = useState<BuddyQuestionnaireFlow>("pending");
  const [questions, setQuestions] = useState<BuddyQuestion[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [questionnaireError, setQuestionnaireError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [eventWeights, setEventWeights] = useState<Record<string, number> | null>(null);
  const [systemDefault, setSystemDefault] = useState<boolean | null>(null);
  const [eventBuddies, setEventBuddies] = useState<EventBuddyRecommendation[]>([]);
  const [isFindingBuddies, setIsFindingBuddies] = useState(false);
  const [recommendationError, setRecommendationError] = useState("");
  const searchParams = new URLSearchParams(window.location.search);
  const eventId = searchParams.get("eventId");
  const eventTitle = searchParams.get("eventTitle");

  useEffect(() => {
    if (!eventId) {
      setQuestionnaireFlow("recommendations");
      setQuestions([]);
      setCurrentQuestionIndex(0);
      setAnswers({});
      setEventBuddies([]);
      return;
    }

    let isMounted = true;

    const loadFlow = async () => {
      try {
        setQuestionnaireFlow("pending");
        setQuestionnaireError("");
        setRecommendationError("");
        setEventBuddies([]);

        if (!user) {
          setQuestionnaireFlow(isAuthLoading ? "pending" : "sign-in");
          return;
        }

        const preferencesEndpoint =
          `/api/match/users/me/events/${eventId}/weights`;
        let savedPreferences: EventPreferenceResponse | null = null;
        try {
          savedPreferences =
            await customFetch<EventPreferenceResponse>(
              preferencesEndpoint,
              { method: "GET" },
            );
        } catch (error) {
          if (!(error instanceof ApiError && error.status === 404)) {
            throw error;
          }
        }

        if (!isMounted) {
          return;
        }

        if (savedPreferences) {
          if (!savedPreferences.answers || !Object.keys(savedPreferences.answers).length) {
            throw new Error("Saved event preferences did not contain answers.");
          }
          setAnswers(savedPreferences.answers);
          setEventWeights(getEventWeights(savedPreferences));
          setSystemDefault(
            typeof savedPreferences.systemDefault === "boolean"
              ? savedPreferences.systemDefault
              : null,
          );
          setQuestionnaireFlow("ready");
          return;
        }

        const eventSpecificQuestions = await loadEventSpecificQuestions();

        if (!isMounted) {
          return;
        }

        setQuestions(eventSpecificQuestions);
        setCurrentQuestionIndex(0);
        setAnswers({});
        setEventWeights(null);
        setSystemDefault(null);
        setQuestionnaireFlow("event-specific");
      } catch {
        if (isMounted) {
          setEventBuddies([]);
          setQuestionnaireError("");
          setQuestionnaireFlow("recommendations");
        }
      }
    };

    void loadFlow();

    return () => {
      isMounted = false;
    };
  }, [eventId, isAuthLoading, user]);

  const currentQuestion = questions[currentQuestionIndex];

  useEffect(() => {
    void getBrowserCoordinates().then((c) => {
      if (c && typeof c.originLatitude === "number" && typeof c.originLongitude === "number") {
        setCoords({ lat: c.originLatitude, lng: c.originLongitude });
      }
    });
  }, []);

  const shouldFetchNearby =
    questionnaireFlow === "recommendations" &&
    eventBuddies.length === 0 &&
    !isFindingBuddies;

  const discoverUsersQuery = useDiscoverUsers(
    {
      page: discoverPage,
      size: 6,
      lat: coords?.lat,
      lng: coords?.lng,
      search: discoverSearch,
      city: discoverCity,
    },
    shouldFetchNearby,
  );

  const nearbyUsers = useMemo(() => {
    const myId = user?.id != null ? String(user.id) : null;
    return (discoverUsersQuery.data?.users ?? []).filter(
      (u) => !myId || String(u.id) !== myId,
    );
  }, [discoverUsersQuery.data?.users, user?.id]);

  const chooseOption = (questionId: string, optionId: string) => {
    setAnswers((current) => ({ ...current, [questionId]: optionId }));
    setQuestionnaireError("");
  };

  const goToNextQuestion = () => {
    if (!currentQuestion) {
      return;
    }

    if (!answers[currentQuestion.id]) {
      setQuestionnaireError("Please choose one answer before continuing.");
      return;
    }

    setQuestionnaireError("");
    setCurrentQuestionIndex((index) => Math.min(index + 1, questions.length - 1));
  };

  const handleSubmit = async () => {
    if (!questions.length || !eventId) {
      return;
    }

    const unanswered = questions.filter((question) => !answers[question.id]);
    if (unanswered.length) {
      setQuestionnaireError("Please answer all questions before submitting your preferences.");
      setCurrentQuestionIndex(Math.max(0, questions.findIndex((question) => !answers[question.id])));
      return;
    }

    if (!user?.id) {
      setQuestionnaireError("Please sign in to continue.");
      return;
    }

    setIsSubmitting(true);
    setQuestionnaireError("");

    try {
      const coordinates = await getBrowserCoordinates();
      const preferenceResponse =
        await customFetch<EventPreferenceResponse>(
          `/api/match/users/me/events/${eventId}/weights`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              answers,
              ...(coordinates ?? {}),
            }),
          },
        );

      setEventWeights(getEventWeights(preferenceResponse));
      setSystemDefault(
        typeof preferenceResponse.systemDefault === "boolean"
          ? preferenceResponse.systemDefault
          : null,
      );
      setQuestionnaireFlow("ready");
    } catch (error) {
      setQuestionnaireError(
        error instanceof Error
          ? error.message
          : "We couldn't save your event preferences. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const findBuddies = async () => {
    const numericEventId = Number(eventId);
    if (!Number.isSafeInteger(numericEventId) || numericEventId <= 0) {
      setRecommendationError("This event has an invalid ID. Reopen it and try again.");
      return;
    }

    setIsFindingBuddies(true);
    setRecommendationError("");

    try {
      const response =
        await customFetch<BuddyRecommendationsResponse>(
          "/api/recommendations/buddies",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ eventId: numericEventId }),
          },
        );

      if (!Array.isArray(response.buddies)) {
        throw new Error("The recommendations response was invalid.");
      }

      setEventBuddies(response.buddies);
      if (response.weightsUsed) {
        setEventWeights(response.weightsUsed);
      }
      setQuestionnaireFlow("recommendations");
    } catch (error) {
      setRecommendationError(
        error instanceof Error
          ? error.message
          : "We couldn't find buddies for this event. Please try again.",
      );
    } finally {
      setIsFindingBuddies(false);
    }
  };

  const renderQuestionnaire = () => {
    if (!currentQuestion) {
      return null;
    }

    const isLastQuestion = currentQuestionIndex === questions.length - 1;

    return (
      <div
        style={{
          maxWidth: 760,
          margin: "0 auto",
          padding: "24px 18px 0",
        }}
      >
        <div
          className="clan-card"
          style={{
            padding: 24,
            background: "#fff",
            borderRadius: 24,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <span className="eyebrow">
              EVENT-SPECIFIC MATCHING
            </span>
            <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", color: "#6b625d", textTransform: "uppercase" }}>
              {currentQuestionIndex + 1} of {questions.length}
            </span>
          </div>

          {currentQuestion.dimension && (
            <div style={{ marginTop: 18, fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", color: "#725d43", textTransform: "uppercase" }}>
              {currentQuestion.dimension}
            </div>
          )}

          <h2 style={{ margin: "18px 0 16px", fontSize: "clamp(1.6rem, 2.3vw, 2.3rem)", letterSpacing: "-0.06em", lineHeight: 1.1 }}>
            {currentQuestion.question}
          </h2>

          <div style={{ display: "grid", gap: 12 }}>
            {currentQuestion.options.map((option) => (
              <button
                type="button"
                key={option.id}
                onClick={() => chooseOption(currentQuestion.id, option.id)}
                style={{
                  width: "100%",
                  borderRadius: 16,
                  border: answers[currentQuestion.id] === option.id ? "1px solid #1f1b1b" : "1px solid #e7dfd6",
                  background: answers[currentQuestion.id] === option.id ? "#f3efe7" : "#fff",
                  padding: "16px 18px",
                  textAlign: "left",
                  fontSize: 15,
                  color: "#1f1b1b",
                  cursor: "pointer",
                  transition: "all 0.2s ease",
                }}
              >
                {option.text}
              </button>
            ))}
          </div>

          {questionnaireError && (
            <p role="alert" style={{ marginTop: 16, color: "#9f1f1f", fontWeight: 600 }}>
              {questionnaireError}
            </p>
          )}

          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 24, flexWrap: "wrap" }}>
            <button
              type="button"
              className="button button-light"
              onClick={() => {
                setQuestionnaireError("");
                setCurrentQuestionIndex((index) => Math.max(index - 1, 0));
              }}
              disabled={currentQuestionIndex === 0}
            >
              Previous
            </button>

            {isLastQuestion ? (
              <button
                type="button"
                className="button button-dark"
                onClick={() => void handleSubmit()}
                disabled={isSubmitting}
              >
                {isSubmitting ? "Submitting..." : "Submit answers"}
              </button>
            ) : (
              <button
                type="button"
                className="button button-dark"
                onClick={goToNextQuestion}
              >
                Next
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <main className="page-shell content-page">
      <PageTitle
        eyebrow={eventId ? "INVITE A BUDDY" : "MATCHED FOR YOU"}
        title={eventId ? "Who would you bring along?" : "People worth meeting."}
        description={
          eventId && eventTitle
            ? `Choose someone to invite to ${eventTitle}.`
            : "Recommended based on your vibe, interests, and shared energy."
        }
        action={
          <Link href={eventId ? "/profile#my-events" : "/buddies"} className="button button-light">
            {eventId ? "Back to My Events" : "Back to buddies"}
          </Link>
        }
      />

      {questionnaireFlow === "pending" ? (
        <LoadingRows />
      ) : questionnaireFlow === "sign-in" ? (
        <EmptyState
          title="Sign in to find event buddies"
          text="Sign in to answer the event questions and get buddy recommendations."
          href="/login"
          cta="Sign in"
        />
      ) : questionnaireFlow === "error" ? (
        <div role="alert" className="error-state">
          <strong>We couldn't load this event's buddy questionnaire.</strong>
          <span>{questionnaireError}</span>
          <button
            type="button"
            className="button button-light"
            onClick={() => window.location.reload()}
          >
            Try again
          </button>
        </div>
      ) : questionnaireFlow === "event-specific" ? (
        renderQuestionnaire()
      ) : eventId && questionnaireFlow === "ready" ? (
        <section className="clan-card" style={{ maxWidth: 760, margin: "24px auto 0", padding: 24 }}>
          <span className="eyebrow">EVENT PREFERENCES SAVED</span>
          <h2 style={{ margin: "12px 0" }}>Ready to find buddies?</h2>
          <p>
            Your answers are saved for {eventTitle || "this event"} and will be used to find compatible buddies.
          </p>
          {systemDefault !== null && (
            <p>
              {systemDefault
                ? "The matching service is using its default weights."
                : "The matching service is using event-specific weights."}
            </p>
          )}
          {eventWeights && (
            <dl style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8 }}>
              {Object.entries(eventWeights).map(([dimension, weight]) => (
                <div key={dimension}>
                  <dt style={{ fontWeight: 700 }}>{dimension}</dt>
                  <dd>{weight}</dd>
                </div>
              ))}
            </dl>
          )}
          {recommendationError && (
            <p role="alert" style={{ color: "#9f1f1f", fontWeight: 600 }}>
              {recommendationError}
            </p>
          )}
          <Button
            type="button"
            onClick={() => void findBuddies()}
            disabled={isFindingBuddies}
          >
            {isFindingBuddies ? "Finding buddies..." : "Continue / Find Buddies"}
          </Button>
        </section>
      ) : eventId && questionnaireFlow === "recommendations" ? (
        isFindingBuddies ? (
          <LoadingRows />
        ) : eventBuddies.length ? (
          <section className="event-buddy-results" aria-labelledby="event-buddy-results-title">
            <header className="event-buddy-results-heading">
              <div>
                <span className="eyebrow">YOUR EVENT MATCHES</span>
                <h2 id="event-buddy-results-title">
                  Buddies for {eventTitle || "this event"}
                </h2>
                <p>{eventBuddies.length} people matched for this event.</p>
              </div>
            </header>
            <div className="event-buddy-grid">
              {eventBuddies.map((buddy) => {
                const name = buddy.firstName || buddy.userName;
                const personId = String(buddy.userId);
                const interests = buddy.sharedInterests ?? [];

                return (
                  <article className="event-buddy-card" key={personId}>
                    <div className="event-buddy-profile">
                      <Avatar person={{ name }} />
                      <div className="event-buddy-copy">
                        <strong title={name}>{name}</strong>
                        <span>
                          {buddy.distance ?? "Distance unavailable"} <span aria-hidden="true">·</span> Rank {buddy.rank}
                        </span>
                      </div>
                      {buddy.score !== null && Number.isFinite(buddy.score) && (
                        <span className="event-buddy-score">
                          {Math.round(buddy.score * 100)}% match
                        </span>
                      )}
                    </div>
                    <div className="event-buddy-interests" aria-label="Shared interests">
                      {interests.length ? (
                        interests.map((interest) => (
                          <span className="tag" key={interest}>{interest}</span>
                        ))
                      ) : (
                        <span className="event-buddy-no-interests">
                          No shared interests listed
                        </span>
                      )}
                    </div>
                    <Button
                      variant="light"
                      onClick={() =>
                        connection.mutate(
                          {
                            data: {
                              personId,
                              message: eventTitle
                                ? `Hey ${name.split(" ")[0]} — want to join me for ${eventTitle}?`
                                : `Hey ${name.split(" ")[0]} — want to join me for this event?`,
                            },
                          },
                          {
                            onSuccess: () => {
                              setSentIds((current) =>
                                current.includes(personId)
                                  ? current
                                  : [...current, personId],
                              );
                            },
                          },
                        )
                      }
                      disabled={connection.isPending || sentIds.includes(personId)}
                    >
                      {sentIds.includes(personId)
                        ? "Request sent"
                        : connection.isPending
                          ? "Sending…"
                          : "Say hi"}
                    </Button>
                  </article>
                );
              })}
            </div>
          </section>
        ) : recommendationError ? (
          <div>
            <div role="alert" className="error-state">
              <strong>We couldn't find buddies for this event.</strong>
              <span>{recommendationError}</span>
              <Button variant="light" onClick={() => void findBuddies()}>
                Try again
              </Button>
            </div>
          </div>
        ) : discoverUsersQuery.isLoading ? (
          <LoadingRows />
        ) : discoverUsersQuery.isError ? (
          <ErrorState retry={() => void discoverUsersQuery.refetch()} />
        ) : (
          <section className="event-buddy-results" aria-labelledby="other-amigos-results-title">
            <header className="event-buddy-results-heading" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
              <div>
                <span className="eyebrow">PEOPLE NEARBY</span>
                <h2 id="other-amigos-results-title">People Nearby</h2>
                <p>
                  No event-specific matches were found yet. Here are eligible Amigo users nearby.
                </p>
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <input
                  type="search"
                  value={discoverSearch}
                  onChange={(e) => {
                    setDiscoverSearch(e.target.value);
                    setDiscoverPage(0);
                  }}
                  placeholder="Search name or interest..."
                  aria-label="Search People Nearby"
                  style={{
                    minHeight: 40,
                    padding: "0 14px",
                    borderRadius: 999,
                    border: "1px solid #ddd3c7",
                    background: "#fff",
                    fontSize: 13,
                  }}
                />
                <input
                  type="search"
                  value={discoverCity}
                  onChange={(e) => {
                    setDiscoverCity(e.target.value);
                    setDiscoverPage(0);
                  }}
                  placeholder="Filter by city..."
                  aria-label="Filter by city"
                  style={{
                    minHeight: 40,
                    padding: "0 14px",
                    borderRadius: 999,
                    border: "1px solid #ddd3c7",
                    background: "#fff",
                    fontSize: 13,
                  }}
                />
              </div>
            </header>
            {nearbyUsers.length ? (
              <>
                <div className="people-grid">
                  {nearbyUsers.map((person) => {
                    const displayName =
                      `${person.firstName ?? ""} ${person.lastName ?? ""}`.trim() ||
                      person.name ||
                      person.userName ||
                      "Amigo";
                    const profileHref = person.userName
                      ? `/profile/${encodeURIComponent(person.userName)}`
                      : `/profile/${encodeURIComponent(String(person.id))}`;
                    const isPending = sentIds.includes(String(person.id));
                    const distanceLabel =
                      typeof person.distance === "number"
                        ? `${person.distance.toFixed(1)} km`
                        : person.distance || undefined;
                    return (
                      <article className="event-buddy-card" key={String(person.id)}>
                        <div className="event-buddy-profile">
                          <Avatar
                            person={{
                              id: person.id,
                              name: displayName,
                              profileImageUrl: person.profileImageUrl ?? undefined,
                            }}
                          />
                          <div className="event-buddy-copy">
                            <strong title={displayName}>{displayName}</strong>
                            <span>
                              {person.userName ? `@${person.userName}` : ""}
                              {person.city ? ` · ${person.city}` : ""}
                              {distanceLabel ? ` · ${distanceLabel}` : ""}
                            </span>
                          </div>
                        </div>
                        <div className="event-buddy-interests" aria-label="Interests">
                          {(person.interests ?? []).length ? (
                            (person.interests ?? []).slice(0, 4).map((interest) => (
                              <span className="tag" key={interest}>{interest}</span>
                            ))
                          ) : (
                            <span className="event-buddy-no-interests">
                              No interests listed
                            </span>
                          )}
                        </div>
                        <div style={{ display: "flex", gap: 8, width: "100%" }}>
                          <Link
                            href={profileHref}
                            className="button button-light"
                            style={{ flex: 1, justifyContent: "center" }}
                          >
                            View Profile
                          </Link>
                          <Button
                            variant={isPending ? "light" : "dark"}
                            disabled={isPending || connection.isPending}
                            onClick={() =>
                              connection.mutate(
                                {
                                  data: {
                                    personId: String(person.id),
                                    message: "Hey! Would love to connect on Amigo.",
                                  },
                                },
                                {
                                  onSuccess: () => {
                                    setSentIds((current) =>
                                      current.includes(String(person.id))
                                        ? current
                                        : [...current, String(person.id)],
                                    );
                                    void qc.invalidateQueries({
                                      queryKey: getGetBuddiesQueryKey(),
                                    });
                                  },
                                },
                              )
                            }
                          >
                            {isPending ? "Pending" : "Send Buddy Request"}
                          </Button>
                        </div>
                      </article>
                    );
                  })}
                </div>
                <div style={{ display: "flex", justifyContent: "center", gap: 12, marginTop: 24 }}>
                  <Button
                    variant="light"
                    disabled={discoverPage === 0}
                    onClick={() => setDiscoverPage((p) => Math.max(0, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="light"
                    disabled={
                      discoverUsersQuery.data?.hasNext === false ||
                      nearbyUsers.length < 6
                    }
                    onClick={() => setDiscoverPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </>
            ) : (
              <EmptyState
                title="No eligible Amigos found"
                text="Try adjusting your search or city filter."
              />
            )}
          </section>
        )
      ) : discoverUsersQuery.isLoading ? (
        <LoadingRows />
      ) : discoverUsersQuery.isError ? (
        <ErrorState retry={() => void discoverUsersQuery.refetch()} />
      ) : nearbyUsers.length ? (
        <div className="people-grid">
          {nearbyUsers.map((person) => {
            const displayName =
              `${person.firstName ?? ""} ${person.lastName ?? ""}`.trim() ||
              person.name ||
              person.userName ||
              "Amigo";
            const profileHref = person.userName
              ? `/profile/${encodeURIComponent(person.userName)}`
              : `/profile/${encodeURIComponent(String(person.id))}`;
            const isPending = sentIds.includes(String(person.id));
            return (
              <article className="event-buddy-card" key={String(person.id)}>
                <div className="event-buddy-profile">
                  <Avatar
                    person={{
                      id: person.id,
                      name: displayName,
                      profileImageUrl: person.profileImageUrl ?? undefined,
                    }}
                  />
                  <div className="event-buddy-copy">
                    <strong title={displayName}>{displayName}</strong>
                    <span>
                      {person.userName ? `@${person.userName}` : ""}
                      {person.city ? ` · ${person.city}` : ""}
                    </span>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, width: "100%" }}>
                  <Link href={profileHref} className="button button-light" style={{ flex: 1, justifyContent: "center" }}>
                    View Profile
                  </Link>
                  <Button
                    variant={isPending ? "light" : "dark"}
                    disabled={isPending || connection.isPending}
                    onClick={() =>
                      connection.mutate(
                        {
                          data: {
                            personId: String(person.id),
                            message: "Hey! Would love to connect on Amigo.",
                          },
                        },
                        {
                          onSuccess: () => {
                            setSentIds((current) =>
                              current.includes(String(person.id))
                                ? current
                                : [...current, String(person.id)],
                            );
                            void qc.invalidateQueries({
                              queryKey: getGetBuddiesQueryKey(),
                            });
                          },
                        },
                      )
                    }
                  >
                    {isPending ? "Pending" : "Send Buddy Request"}
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <EmptyState
          title="No recommendations yet"
          text="We’re still learning who you’d click with. Try another vibe check soon."
        />
      )}
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* BUDDIES                                                                    */
/* -------------------------------------------------------------------------- */

export function BuddiesPage() {
  const { data, isLoading, isError, refetch } =
    useGetBuddies();

  const plans = useListPlans();
  const joinPlan = useJoinPlan();
  const connection = useCreateConnection();
  const respondToConnection = useRespondToConnection();

  const qc = useQueryClient();

  const [sentIds, setSentIds] = useState<string[]>([]);
  const [discoverSearch, setDiscoverSearch] = useState("");
  const [discoverSort, setDiscoverSort] = useState<"distance" | "compatibility" | "interests">("distance");
  const [joinedPlanIds, setJoinedPlanIds] = useState<
    string[]
  >([]);

  const actionFor = (
    id: string,
    message = "Want to connect and make a plan?",
  ) => (
    <Button
      variant="light"
      onClick={() =>
        connection.mutate(
          {
            data: {
              personId: id,
              message,
            },
          },
          {
            onSuccess: () => {
              setSentIds((current) =>
                current.includes(id)
                  ? current
                  : [...current, id],
              );

              void qc.invalidateQueries({
                queryKey: getGetBuddiesQueryKey(),
              });
            },
          },
        )
      }
      disabled={
        connection.isPending || sentIds.includes(id)
      }
    >
      {sentIds.includes(id)
        ? "Request sent"
        : connection.isPending
          ? "Sending…"
          : "Say hi"}
    </Button>
  );

  return (
    <main className="page-shell content-page">
      <PageTitle
        eyebrow="YOUR PEOPLE"
        title="Better, together."
        description="Your people, plans, and the ones you have yet to meet."
        action={
          <Link
            href="/buddies/discover"
            className="button button-dark"
          >
            Find people
            <ArrowRight size={16} />
          </Link>
        }
      />

      {isLoading ? (
        <LoadingRows />
      ) : isError ? (
        <ErrorState retry={() => void refetch()} />
      ) : (
        data && (
          <>
            <section className="section-block">
              <SectionHeading
                title="Upcoming together"
                href="/plans"
                link="Make a plan"
              />

              {data.upcomingPlans?.length ? (
                data.upcomingPlans.map((plan) => (
                  <PlanRow key={plan.id} plan={plan} />
                ))
              ) : plans.data?.length ? (
                plans.data.slice(0, 2).map((plan) => {
                  const joined =
                    plan.isJoined ||
                    joinedPlanIds.includes(plan.id);

                  return (
                    <PlanRow
                      key={plan.id}
                      plan={plan}
                      action={
                        <Button
                          variant="light"
                          disabled={
                            joinPlan.isPending || joined
                          }
                          onClick={() =>
                            joinPlan.mutate(
                              { planId: plan.id },
                              {
                                onSuccess: () => {
                                  setJoinedPlanIds(
                                    (current) =>
                                      current.includes(
                                        plan.id,
                                      )
                                        ? current
                                        : [
                                            ...current,
                                            plan.id,
                                          ],
                                  );

                                  void qc.invalidateQueries({
                                    queryKey:
                                      getListPlansQueryKey(),
                                  });

                                  void qc.invalidateQueries({
                                    queryKey:
                                      getGetBuddiesQueryKey(),
                                  });
                                },
                              },
                            )
                          }
                        >
                          {joined
                            ? "Joined"
                            : joinPlan.isPending
                              ? "Joining…"
                              : "Join"}
                        </Button>
                      }
                    />
                  );
                })
              ) : (
                <EmptyState
                  title="A plan is waiting to happen"
                  text="Get something on the calendar with your people."
                  href="/plans"
                  cta="Create a plan"
                />
              )}
            </section>

            <section className="section-block">
              <SectionHeading title="Connection requests" />

              {respondToConnection.isError && (
                <p className="form-error" role="alert">
                  Couldn't update that request. Please try
                  again.
                </p>
              )}

              {data.requests?.length ? (
                <div className="people-grid">
                  {data.requests.map((p) => (
                    <PersonCard
                      key={p.id}
                      person={p}
                      action={
                        <div className="request-actions">
                          <Button
                            onClick={() =>
                              respondToConnection.mutate(
                                {
                                  personId: p.id,
                                  data: {
                                    action: "accept",
                                  },
                                },
                                {
                                  onSuccess: () =>
                                    void qc.invalidateQueries(
                                      {
                                        queryKey:
                                          getGetBuddiesQueryKey(),
                                      },
                                    ),
                                },
                              )
                            }
                            disabled={
                              respondToConnection.isPending
                            }
                          >
                            {respondToConnection.isPending
                              ? "Updating…"
                              : "Accept"}
                          </Button>

                          <Button
                            variant="light"
                            onClick={() =>
                              respondToConnection.mutate(
                                {
                                  personId: p.id,
                                  data: {
                                    action: "ignore",
                                  },
                                },
                                {
                                  onSuccess: () =>
                                    void qc.invalidateQueries(
                                      {
                                        queryKey:
                                          getGetBuddiesQueryKey(),
                                      },
                                    ),
                                },
                              )
                            }
                            disabled={
                              respondToConnection.isPending
                            }
                          >
                            Ignore
                          </Button>
                        </div>
                      }
                    />
                  ))}
                </div>
              ) : (
                <div className="inline-empty">
                  No new requests just yet.
                </div>
              )}
            </section>

            <section className="section-block">
              <SectionHeading title="Your connections" />

              {data.connections?.length ? (
                <div className="people-grid">
                  {data.connections.map((p) => (
                    <PersonCard
                      key={p.id}
                      person={p}
                      action={
                        <Link
                          href="/messages"
                          className="button button-light"
                        >
                          Message
                        </Link>
                      }
                    />
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="Room for a few more good people"
                  text="Find folks who like what you like."
                  href="/buddies/discover"
                  cta="Discover people"
                />
              )}
            </section>

            <section className="section-block">
              <SectionHeading
                title="People to meet"
                href="/buddies/discover"
              />

              <div className="people-grid">
                {data.suggestions
                  ?.slice(0, 3)
                  .map((p) => (
                    <PersonCard
                      key={p.id}
                      person={p}
                      action={actionFor(p.id)}
                    />
                  ))}
              </div>
            </section>
          </>
        )
      )}
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* PEOPLE DISCOVERY                                                            */
/* -------------------------------------------------------------------------- */

export function PeopleDiscoverPage() {
  const { data, isLoading, isError, refetch } =
    useListPeople();

  const mutation = useCreateConnection();
  const qc = useQueryClient();

  const [sentIds, setSentIds] = useState<string[]>([]);
  const [discoverSearch, setDiscoverSearch] = useState("");
  const [discoverSort, setDiscoverSort] = useState<"distance" | "compatibility" | "interests">("distance");

  return (
    <main className="page-shell content-page">
      <PageTitle
        eyebrow="PEOPLE NEAR YOU"
        title="Your kind of people."
        description="Meet someone new around the things you already love."
      />

      <div className="filter-row">
        <span className="filter-chip selected">
          <Compass size={14} />
          Near you
        </span>

        <Link href="/search" className="filter-chip">
          <Search size={14} />
          Search interests
        </Link>
      </div>

      {isLoading ? (
        <LoadingRows />
      ) : isError ? (
        <ErrorState retry={() => void refetch()} />
      ) : data?.length ? (
        <div className="people-grid">
          {data.map((p) => (
            <PersonCard
              key={p.id}
              person={p}
              action={
                <Button
                  onClick={() =>
                    mutation.mutate(
                      {
                        data: {
                          personId: p.id,
                          message:
                            "Hey, we have a few things in common. Want to connect?",
                        },
                      },
                      {
                        onSuccess: () => {
                          setSentIds((current) =>
                            current.includes(p.id)
                              ? current
                              : [...current, p.id],
                          );

                          void qc.invalidateQueries({
                            queryKey:
                              getGetBuddiesQueryKey(),
                          });
                        },
                      },
                    )
                  }
                  disabled={
                    mutation.isPending ||
                    sentIds.includes(p.id)
                  }
                >
                  {sentIds.includes(p.id)
                    ? "Request sent"
                    : mutation.isPending
                      ? "Sending…"
                      : "Connect"}
                </Button>
              }
            />
          ))}
        </div>
      ) : (
        <EmptyState
          title="Nobody new in your orbit"
          text="Try again later or explore a community."
          href="/clans"
          cta="Find a community"
        />
      )}
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* PROFILE                                                                    */
/* -------------------------------------------------------------------------- */

export function ProfilePage() {
  const [, navigate] = useLocation();
  const { updateUser, logout } = useAuth();
  const [profile, setProfile] = useState<AmigoProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [tasteProfile, setTasteProfile] = useState<TasteProfileResponse | null>(null);
  const [tasteLoading, setTasteLoading] = useState(true);
  const [tasteError, setTasteError] = useState("");
  const [tasteNotCreated, setTasteNotCreated] = useState(false);
  const [tasteRetry, setTasteRetry] = useState(0);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [userName, setUserName] = useState("");
  const [bio, setBio] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [gender, setGender] = useState("");
  const [city, setCity] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [activeProfileTab, setActiveProfileTab] = useState<
    "upcoming" | "hosted" | "past" | "memories" | "interests" | "about" | "amigos"
  >(() => (window.location.hash === "#my-events" ? "upcoming" : "upcoming"));
  const [memoriesCount, setMemoriesCount] = useState(0);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const myEventsQuery = useMyEvents(Boolean(profile));
  const createdByMeQuery = useCreatedByMeEvents(Boolean(profile));
  const buddiesQuery = useGetBuddies({
    query: {
      queryKey: getGetBuddiesQueryKey(),
      enabled: Boolean(profile),
    },
  });

  const { upcomingEvents, pastEvents, hostedEvents } = useMemo(() => {
    const myList = Array.isArray(myEventsQuery.data) ? myEventsQuery.data : [];
    const hostedList = (Array.isArray(createdByMeQuery.data)
      ? createdByMeQuery.data
      : []
    ).filter((ev) => resolveEventSource(ev) !== "ADMIN");
    const combinedMap = new Map<string, EventResponse>();
    for (const ev of [...myList, ...hostedList]) {
      combinedMap.set(String(ev.id), ev);
    }

    const now = Date.now();
    const upcoming: EventResponse[] = [];
    const past: EventResponse[] = [];

    for (const ev of combinedMap.values()) {
      const time = parseEventDate(ev.startTime)?.getTime();
      if (time !== undefined && time < now - 60 * 60 * 1000) {
        past.push(ev);
      } else {
        upcoming.push(ev);
      }
    }

    upcoming.sort(
      (a, b) =>
        (parseEventDate(a.startTime)?.getTime() ?? Number.MAX_SAFE_INTEGER) -
        (parseEventDate(b.startTime)?.getTime() ?? Number.MAX_SAFE_INTEGER),
    );
    past.sort(
      (a, b) =>
        (parseEventDate(b.startTime)?.getTime() ?? 0) -
        (parseEventDate(a.startTime)?.getTime() ?? 0),
    );

    return {
      upcomingEvents: upcoming,
      pastEvents: past,
      hostedEvents: hostedList,
    };
  }, [myEventsQuery.data, createdByMeQuery.data]);

  const [amigosModalOpen, setAmigosModalOpen] = useState(false);

  const myAmigos = useMemo(
    () => normalizeBuddiesFeed(buddiesQuery.data).connections,
    [buddiesQuery.data],
  );

  const isSetup = !profile?.bio && !profile?.city && !profile?.dateOfBirth;

  const handlePhotoUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setPhotoError("");
    setUploadingPhoto(true);
    try {
      const { secureUrl } = await uploadImageToCloudinary(file);
      const updated = await amigoApi<AmigoProfile>("/api/profile", {
        method: "PUT",
        body: JSON.stringify({ profileImageUrl: secureUrl }),
      });
      setProfile(updated);
      updateUser({ profileImageUrl: updated.profileImageUrl ?? secureUrl });
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : "Could not upload profile photo.",
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    setPhotoError("");
    setUploadingPhoto(true);
    try {
      const updated = await amigoApi<AmigoProfile>("/api/profile", {
        method: "PUT",
        body: JSON.stringify({ profileImageUrl: null }),
      });
      setProfile(updated);
      updateUser({ profileImageUrl: null });
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : "Could not remove profile photo.",
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      navigate("/");
    }
  };

  const loadProfile = async () => {
    setLoading(true);
    setError("");

    try {
      const data = await amigoApi<AmigoProfile>("/api/profile");
      setProfile(data);
      setFirstName(data.firstName ?? "");
      setLastName(data.lastName ?? "");
      setUserName(data.userName ?? "");
      setBio(data.bio ?? "");
      setDateOfBirth(data.dateOfBirth ?? "");
      setGender(data.gender ?? "");
      setCity(data.city ?? "");
      updateUser({
        firstName: data.firstName,
        lastName: data.lastName,
        userName: data.userName,
        profileImageUrl: data.profileImageUrl ?? null,
      });
    } catch (err) {
      setError(getApiError(err, "Unable to load your profile."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProfile();
  }, []);

  useEffect(() => {
    if (!loading && profile && window.location.hash === "#my-events") {
      window.requestAnimationFrame(() => {
        document.getElementById("my-events")?.scrollIntoView({
          block: "start",
          behavior: "smooth",
        });
      });
    }
  }, [loading, profile]);

  useEffect(() => {
    let active = true;

    const loadTasteProfile = async () => {
      setTasteLoading(true);
      setTasteError("");
      setTasteNotCreated(false);

      try {
        const data = await tasteProfileApi.getProfile();
        if (active) {
          setTasteProfile(data);
          setTasteNotCreated(!data.initialized);
        }
      } catch (err) {
        if (!active) {
          return;
        }

        const data = err instanceof ApiError ? err.data : undefined;
        const message =
          typeof data === "object" && data !== null && "message" in data
            ? data.message
            : undefined;
        if (
          err instanceof ApiError &&
          err.status === 400 &&
          (message === "Taste profile has not been generated yet" ||
            err.message.includes("Taste profile has not been generated yet"))
        ) {
          setTasteProfile(null);
          setTasteNotCreated(true);
        } else {
          setTasteError(getApiError(err, "Unable to load your taste fingerprint."));
        }
      } finally {
        if (active) {
          setTasteLoading(false);
        }
      }
    };

    void loadTasteProfile();
    return () => {
      active = false;
    };
  }, [tasteRetry]);

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (!firstName.trim() || !lastName.trim() || !userName.trim()) {
      setError("First name, last name and username are required.");
      return;
    }

    setSaving(true);

    try {
      const updated = await amigoApi<AmigoProfile>("/api/profile", {
        method: "PUT",
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          userName: userName.trim(),
          bio: bio.trim(),
          dateOfBirth: dateOfBirth || null,
          gender: gender || null,
          city: city.trim(),
        }),
      });

      setProfile(updated);
      updateUser({
        firstName: updated.firstName,
        lastName: updated.lastName,
        userName: updated.userName,
        profileImageUrl: updated.profileImageUrl ?? profile?.profileImageUrl ?? null,
      });
      if (isSetup) {
        navigate("/interests");
      } else {
        setEditing(false);
      }
    } catch (err) {
      setError(getApiError(err, "We couldn't save your profile."));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <main className="page-shell content-page">
        <LoadingRows count={4} />
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="page-shell content-page narrow-page">
        <ErrorState retry={() => void loadProfile()} />
        {error && <p className="form-error mt-4">{error}</p>}
      </main>
    );
  }

  const fullName = `${profile.firstName ?? ""} ${profile.lastName ?? ""}`.trim();
  const fingerprintDimensions = Object.entries(tasteProfile?.dimensions ?? {})
    .map(([name, value]) => ({
      name: formatEnum(name),
      value: Math.round(Math.max(0, Math.min(100, ((value + 1) / 2) * 100))),
    }))
    .filter((dimension) => Number.isFinite(dimension.value))
    .sort((first, second) => second.value - first.value)
    .slice(0, 6);
  const fingerprintTags = Object.entries(tasteProfile?.tags ?? {})
    .filter(([, score]) => Number.isFinite(score) && score > 0)
    .sort(([, first], [, second]) => second - first)
    .slice(0, 8);

  return (
    <main className="page-shell content-page">
      {isSetup && <SetupProgress current={1} />}

      <div className="profile-head">
        <div className="relative">
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="sr-only"
            aria-label="Upload profile photo"
            onChange={(e) => void handlePhotoUpload(e)}
          />
          <Avatar
            person={{
              id: profile.id,
              name: fullName || profile.userName,
              firstName: profile.firstName,
              lastName: profile.lastName,
              userName: profile.userName,
              profileImageUrl: profile.profileImageUrl,
            }}
            size="lg"
          />
          <button
            type="button"
            onClick={() => avatarInputRef.current?.click()}
            disabled={uploadingPhoto}
            aria-label="Change profile photo"
            title="Change profile photo"
            style={{
              position: "absolute",
              bottom: -2,
              right: -2,
              width: 30,
              height: 30,
              borderRadius: "50%",
              background: "#181715",
              color: "#fff",
              border: "2px solid #fff",
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
            }}
          >
            {uploadingPhoto ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Camera size={14} />
            )}
          </button>
          {profile.faceVerified && profile.livenessVerified && !uploadingPhoto && (
            <span className="absolute -top-1 -right-1 rounded-full bg-[#ff6545] p-1 text-white shadow-lg">
              <ShieldCheck size={14} />
            </span>
          )}
        </div>

        <div>
          <span className="eyebrow">
            {isSetup ? "LET'S BUILD YOUR PROFILE" : "YOUR SOCIAL PROFILE"}
          </span>
          <h1 className="display">{fullName || profile.userName}</h1>
          <p className="subtle">
            <MapPin size={15} />
            {profile.city || "Add your city"}
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 6 }}>
            <button
              type="button"
              className="text-link"
              style={{ fontSize: 13 }}
              disabled={uploadingPhoto}
              onClick={() => avatarInputRef.current?.click()}
            >
              {uploadingPhoto
                ? "Uploading photo…"
                : profile.profileImageUrl
                  ? "Change photo"
                  : "Upload photo"}
            </button>
            {profile.profileImageUrl && !uploadingPhoto && (
              <button
                type="button"
                className="text-link"
                style={{ fontSize: 13, color: "#9f1f1f" }}
                onClick={() => void handleRemovePhoto()}
              >
                Remove photo
              </button>
            )}
          </div>
          {photoError && (
            <p role="alert" style={{ margin: "4px 0 0", fontSize: 12, color: "#9f1f1f" }}>
              {photoError}
            </p>
          )}
        </div>

        <div className="profile-head-actions">
          {!isSetup && (
            <button
              type="button"
              className="button button-light"
              onClick={() => {
                setActiveProfileTab("about");
                setEditing(true);
              }}
            >
              Edit profile
            </button>
          )}
          <button
            type="button"
            className="button button-light"
            onClick={() => void handleLogout()}
          >
            <LogOut size={16} />
            Log out
          </button>
        </div>
      </div>

      {!isSetup && (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl border border-[#ece6de] bg-[#fbfaf8] p-4 sm:max-w-[600px] sm:grid-cols-4">
            <button
              type="button"
              onClick={() => setAmigosModalOpen(true)}
              style={{
                background: "transparent",
                border: "none",
                padding: 0,
                textAlign: "left",
                cursor: "pointer",
              }}
            >
              <strong style={{ display: "block", fontSize: 18 }}>
                {myAmigos.length}
              </strong>
              <span className="subtle" style={{ fontSize: 12, textDecoration: "underline" }}>
                Amigos
              </span>
            </button>
            <div>
              <strong style={{ display: "block", fontSize: 18 }}>
                {Array.isArray(myEventsQuery.data) ? myEventsQuery.data.length : 0}
              </strong>
              <span className="subtle" style={{ fontSize: 12 }}>
                Events Attended
              </span>
            </div>
            <div>
              <strong style={{ display: "block", fontSize: 18 }}>
                {hostedEvents.length}
              </strong>
              <span className="subtle" style={{ fontSize: 12 }}>
                Events Hosted
              </span>
            </div>
            <div>
              <strong style={{ display: "block", fontSize: 18 }}>
                {memoriesCount}
              </strong>
              <span className="subtle" style={{ fontSize: 12 }}>
                Travel Memories
              </span>
            </div>
          </div>
        </>
      )}

      {!isSetup && amigosModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            zIndex: 100,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
          onClick={() => setAmigosModalOpen(false)}
        >
          <div
            className="form-panel"
            style={{
              maxWidth: 460,
              width: "100%",
              maxHeight: "80vh",
              overflowY: "auto",
              background: "#fff",
              marginTop: 0,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
              <strong style={{ fontSize: 17 }}>My Amigos ({myAmigos.length})</strong>
              <button
                type="button"
                className="button button-light"
                style={{ padding: "4px 10px", fontSize: 13 }}
                onClick={() => setAmigosModalOpen(false)}
              >
                Close
              </button>
            </div>
            {myAmigos.length === 0 ? (
              <p className="subtle" style={{ margin: "16px 0", textAlign: "center" }}>
                No amigos yet. Connect with people from Explore or Events!
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {myAmigos.map((amigo) => {
                  const rec = amigo as unknown as Record<string, unknown>;
                  const first = typeof rec.firstName === "string" ? rec.firstName.trim() : "";
                  const last = typeof rec.lastName === "string" ? rec.lastName.trim() : "";
                  const full = [first, last].filter(Boolean).join(" ");
                  const displayName =
                    (typeof rec.name === "string" && rec.name.trim()) ||
                    full ||
                    (typeof rec.fullName === "string" && rec.fullName.trim()) ||
                    (typeof rec.userName === "string" && rec.userName.trim()) ||
                    (typeof rec.username === "string" && rec.username.trim()) ||
                    "Amigo";
                  const handle =
                    (typeof rec.userName === "string" && rec.userName.trim()) ||
                    (typeof rec.username === "string" && rec.username.trim()) ||
                    "";
                  const targetId = rec.userId ?? rec.id ?? amigo.id;
                  return (
                    <Link
                      key={String(targetId)}
                      href={handle ? `/profile/${encodeURIComponent(handle)}` : `/profile/${encodeURIComponent(String(targetId))}`}
                      onClick={() => setAmigosModalOpen(false)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: "10px 12px",
                        borderRadius: 12,
                        border: "1px solid #ece6de",
                        background: "#fbfaf8",
                        textDecoration: "none",
                        color: "inherit",
                      }}
                    >
                      <Avatar person={{ ...amigo, name: displayName }} size="sm" />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <strong style={{ display: "block", fontSize: 14 }}>{displayName}</strong>
                        {handle && (
                          <span className="subtle" style={{ fontSize: 12 }}>@{handle}</span>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {!isSetup && activeProfileTab === "upcoming" && (
        <section id="my-events" className="mt-5">
          {myEventsQuery.isLoading ? (
            <LoadingRows count={2} />
          ) : myEventsQuery.isError && !upcomingEvents.length ? (
            <ErrorState retry={() => void myEventsQuery.refetch()} />
          ) : upcomingEvents.length ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {upcomingEvents.map((ev) => (
                <PublicEventCard key={ev.id} event={ev} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No upcoming events"
              text="Events you mark as Going or host will appear here."
              href="/events"
              cta="Browse Events"
            />
          )}
        </section>
      )}

      {!isSetup && activeProfileTab === "hosted" && (
        <section className="mt-5 space-y-6">
          {createdByMeQuery.isLoading ? (
            <LoadingRows count={2} />
          ) : createdByMeQuery.isError ? (
            <ErrorState retry={() => void createdByMeQuery.refetch()} />
          ) : hostedEvents.length ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {hostedEvents.map((ev) => (
                <PublicEventCard key={ev.id} event={ev} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No hosted events yet"
              text="Events you list for the community will appear here."
              href="/events"
              cta="List an Event"
            />
          )}
        </section>
      )}

      {!isSetup && activeProfileTab === "past" && (
        <section className="mt-5">
          {myEventsQuery.isLoading ? (
            <LoadingRows count={2} />
          ) : pastEvents.length ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {pastEvents.map((ev) => (
                <PublicEventCard key={ev.id} event={ev} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No past events yet"
              text="Events you've attended will appear here after they conclude."
            />
          )}
        </section>
      )}

      {!isSetup && (
        <div className="mt-6">
          <TravelMemoriesGallery
            usernameOrId={profile.userName || String(profile.id)}
            isOwner={true}
            onCountChange={setMemoriesCount}
          />
        </div>
      )}

      {!isSetup && activeProfileTab === "amigos" && (
        <section className="mt-5">
          {buddiesQuery.isLoading ? (
            <LoadingRows count={2} />
          ) : buddiesQuery.isError ? (
            <ErrorState retry={() => void buddiesQuery.refetch()} />
          ) : myAmigos.length ? (
            <div className="people-grid">
              {myAmigos.map((person) => (
                <PersonCard
                  key={person.id}
                  person={person}
                  action={
                    <Link href="/my-amigos?tab=chats" className="button button-light">
                      <MessageCircle size={15} /> Message
                    </Link>
                  }
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No Amigos yet"
              text="Explore events and connect with people nearby."
              href="/explore"
              cta="Explore BuddySync"
            />
          )}
        </section>
      )}

      {(isSetup || editing) && (
      <div
        style={
          !isSetup
            ? {
                position: "fixed",
                inset: 0,
                background: "rgba(0,0,0,0.5)",
                zIndex: 100,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 16,
              }
            : undefined
        }
      >
      <form
        className="form-panel mt-8"
        onSubmit={saveProfile}
        style={
          !isSetup
            ? {
                maxWidth: 640,
                width: "100%",
                maxHeight: "90vh",
                overflowY: "auto",
                marginTop: 0,
                background: "#fff",
              }
            : undefined
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          <ProfileField label="First name" value={firstName} onChange={setFirstName} required />
          <ProfileField label="Last name" value={lastName} onChange={setLastName} />
        </div>

        <ProfileField label="Username" value={userName} onChange={setUserName} prefix="@" required />

        <label>
          Bio
          <textarea
            value={bio}
            onChange={(event) => setBio(event.target.value)}
            placeholder="Tell people what kind of person they might meet."
            maxLength={240}
            rows={4}
          />
        </label>

        <div className="grid gap-4 md:grid-cols-2">
          <label>
            Date of birth
            <input
              type="date"
              value={dateOfBirth}
              onChange={(event) => setDateOfBirth(event.target.value)}
            />
          </label>

          <label>
            Gender
            <select value={gender} onChange={(event) => setGender(event.target.value)}>
              <option value="">Prefer not to say</option>
              <option value="MALE">Male</option>
              <option value="FEMALE">Female</option>
              <option value="NON_BINARY">Non-binary</option>
              <option value="OTHER">Other</option>
            </select>
          </label>
        </div>

        <label>
          City
          <div className="relative">
            <MapPinned size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-black/35" />
            <input
              value={city}
              onChange={(event) => setCity(event.target.value)}
              placeholder="Una, Himachal Pradesh"
              className="pl-11"
              style={{ paddingLeft: 42 }}
            />
          </div>
        </label>

        {error && <p className="form-error">{error}</p>}

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-[#69738d]">
            You can change these details later from your profile.
          </p>

          <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
            {!isSetup && (
              <button
                type="button"
                className="button button-light"
                onClick={() => {
                  setFirstName(profile.firstName ?? "");
                  setLastName(profile.lastName ?? "");
                  setUserName(profile.userName ?? "");
                  setBio(profile.bio ?? "");
                  setDateOfBirth(profile.dateOfBirth ?? "");
                  setGender(profile.gender ?? "");
                  setCity(profile.city ?? "");
                  setError("");
                  setEditing(false);
                }}
              >
                Cancel
              </button>
            )}
            <button type="submit" className="button button-dark" disabled={saving}>
              {saving ? "Saving…" : isSetup ? "Continue to interests" : "Save changes"}
              {!saving && <ArrowRight size={16} />}
            </button>
          </div>
        </div>
      </form>
      </div>
      )}

      {!isSetup && (
        <section className="form-panel mt-8 profile-summary-panel">
          <div className="profile-summary-heading">
            <div>
              <span className="eyebrow">YOUR DETAILS</span>
              <h2>Profile information</h2>
            </div>
            <button
              type="button"
              className="button button-light"
              onClick={() => setEditing(true)}
            >
              Edit profile
            </button>
          </div>
          <p className="profile-summary-bio">
            {profile.bio || "Add a short bio to tell people a little about you."}
          </p>
          <div className="profile-summary-grid">
            <div><span>Username</span><strong>@{profile.userName}</strong></div>
            <div><span>City</span><strong>{profile.city || "Not set"}</strong></div>
            <div><span>Date of birth</span><strong>{profile.dateOfBirth || "Not set"}</strong></div>
            <div><span>Gender</span><strong>{profile.gender ? formatEnum(profile.gender) : "Not set"}</strong></div>
          </div>
        </section>
      )}

      {true && (
      <section className="section-block profile-fingerprint">
        <SectionHeading title="Your taste fingerprint" />
        {tasteLoading ? (
          <LoadingRows count={2} />
        ) : tasteError ? (
          <div className="error-state" role="alert">
            <strong>Fingerprint details didn’t load.</strong>
            <span>{tasteError}</span>
            <button type="button" className="button button-light" onClick={() => setTasteRetry((retry) => retry + 1)}>
              Try again
            </button>
          </div>
        ) : tasteNotCreated || !tasteProfile?.initialized ? (
          <div className="profile-fingerprint-empty">
            <AudioLines size={22} />
            <div>
              <strong>Your fingerprint is waiting to be created.</strong>
              <span>Answer a few quick questions to build your taste profile.</span>
            </div>
            <Link href="/taste-profile" className="button button-dark">
              Build fingerprint
              <ArrowRight size={16} />
            </Link>
          </div>
        ) : (
          <div className="profile-fingerprint-card">
            <div className="profile-fingerprint-title">
              <span className="profile-fingerprint-icon"><Fingerprint size={21} /></span>
              <div>
                <span className="eyebrow">YOUR VIBE AT A GLANCE</span>
                <h2>What makes an event feel like you</h2>
              </div>
              <Link href="/taste-profile" className="text-link">View fingerprint <ArrowRight size={15} /></Link>
            </div>
            {fingerprintDimensions.length ? (
              <div className="profile-fingerprint-dimensions">
                {fingerprintDimensions.map((dimension) => (
                  <div className="profile-fingerprint-dimension" key={dimension.name}>
                    <div><span>{dimension.name}</span><strong>{dimension.value}%</strong></div>
                    <div className="profile-fingerprint-track">
                      <span style={{ width: `${dimension.value}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="subtle">Your taste signals will appear here as Amigo learns more.</p>
            )}
            {fingerprintTags.length > 0 && (
              <div className="tag-row profile-fingerprint-tags">
                {fingerprintTags.map(([tag]) => (
                  <span className="tag" key={tag}>{formatEnum(tag)}</span>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
      )}

      {!isSetup && (
        <section className="section-block">
          <SectionHeading title="Your verification status" />
          <div className="grid gap-3 md:grid-cols-3">
            <VerificationCard label="Email" verified={profile.emailVerified} />
            <VerificationCard label="Face" verified={profile.faceVerified} />
            <VerificationCard label="Liveness" verified={profile.livenessVerified} />
          </div>
        </section>
      )}
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* PERSON PROFILE                                                              */
/* -------------------------------------------------------------------------- */

export function PersonProfilePage() {
  const { userId = "" } = useParams<{
    userId: string;
  }>();

  const query = useGetPerson(userId);
  const connect = useCreateConnection();
  const qc = useQueryClient();

  const [sent, setSent] = useState(false);

  if (query.isLoading) {
    return (
      <main className="page-shell content-page">
        <LoadingRows />
      </main>
    );
  }

  if (query.isError || !query.data) {
    return (
      <main className="page-shell content-page">
        <ErrorState retry={() => void query.refetch()} />
      </main>
    );
  }

  const {
    person,
    sharedInterests,
    sharedEvent,
    upcomingPlans,
    clans,
  } = query.data;

  return (
    <main className="page-shell content-page">
      <Link
        href="/buddies/discover"
        className="back-link"
      >
        ← People
      </Link>

      <div className="profile-head profile-other">
        <Avatar person={person} size="lg" />

        <div>
          <span className="eyebrow">
            {person.match}% YOU-GET-EACH-OTHER
          </span>

          <h1 className="display">{person.name}</h1>

          <p className="subtle">
            <MapPin size={15} />
            {person.location} · {person.distance} away
          </p>
        </div>

        <div className="profile-cta">
          <Button
            onClick={() =>
              connect.mutate(
                {
                  data: {
                    personId: person.id,
                    message:
                      "Hey, looks like we have things in common. Want to connect?",
                  },
                },
                {
                  onSuccess: () => {
                    setSent(true);

                    void qc.invalidateQueries({
                      queryKey: getGetBuddiesQueryKey(),
                    });
                  },
                },
              )
            }
            disabled={connect.isPending || sent}
          >
            {sent
              ? "Request sent"
              : connect.isPending
                ? "Sending…"
                : "Connect"}
          </Button>

          <Link
            href="/messages"
            className="button button-light"
          >
            <MessageCircle size={15} />
            Message
          </Link>
        </div>
      </div>

      <p className="profile-bio">{person.bio}</p>

      {sharedInterests?.length > 0 && (
        <div className="shared-note">
          <Heart size={16} />
          You both love {sharedInterests.join(", ")}
          {sharedEvent &&
            ` · both interested in ${sharedEvent}`}
        </div>
      )}

      <div className="tag-row">
        {person.interests?.map((i) => (
          <span className="tag" key={i}>
            {i}
          </span>
        ))}
      </div>

      <section className="section-block">
        <SectionHeading title="Plans on their calendar" />

        {upcomingPlans?.length ? (
          upcomingPlans.map((p) => (
            <PlanRow plan={p} key={p.id} />
          ))
        ) : (
          <div className="inline-empty">
            No plans shared yet. Start one together.
          </div>
        )}
      </section>

      <section className="section-block">
        <SectionHeading title="Communities" />

        {clans?.length ? (
          <div className="clan-grid">
            {clans.map((c) => (
              <ClanCard clan={c} key={c.id} />
            ))}
          </div>
        ) : (
          <div className="inline-empty">
            No communities listed yet.
          </div>
        )}
      </section>
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* CLANS                                                                      */
/* -------------------------------------------------------------------------- */

export function ClansPage() {
  const [category, setCategory] = useState("Everything");

  const params = useMemo(
    () => (category === "Everything" ? {} : { category }),
    [category],
  );

  const query = useListClans(params);

  return (
    <main className="page-shell content-page">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 16,
          marginBottom: 20,
        }}
      >
        <div className="filter-row" style={{ flex: 1, minWidth: 0, margin: 0 }}>
          {[
            "Everything",
            "Movies",
            "Sports",
            "Food",
            "Art",
            "Creative",
            "Music",
            "Outdoors",
          ].map((c) => (
            <button
              key={c}
            className={`filter-chip ${
              category === c ? "selected" : ""
            }`}
            onClick={() => setCategory(c)}
          >
            {c}
          </button>
        ))}
        </div>
        <Link
          href="/clans/create"
          className="button button-dark"
          style={{ flexShrink: 0 }}
        >
          <Plus size={16} />
          Start a community
        </Link>
      </div>

      {query.isLoading ? (
        <LoadingRows />
      ) : query.isError ? (
        <ErrorState retry={() => void query.refetch()} />
      ) : query.data?.length ? (
        <div className="clan-grid">
          {query.data.map((c) => (
            <ClanCard key={c.id} clan={c} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="Your community is still out there"
          text="Try another category, or start one of your own."
          href="/clans/create"
          cta="Create a community"
        />
      )}
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* CLAN                                                                       */
/* -------------------------------------------------------------------------- */

export function ClanPage() {
  const { clanId = "" } = useParams<{
    clanId: string;
  }>();
  const [, navigate] = useLocation();
  const { isAuthenticated } = useAuth();

  const query = useGetClan(clanId);
  const join = useJoinClan();
  const qc = useQueryClient();

  if (query.isLoading) {
    return (
      <main className="page-shell content-page">
        <LoadingRows />
      </main>
    );
  }

  if (query.isError || !query.data) {
    return (
      <main className="page-shell content-page">
        <ErrorState retry={() => void query.refetch()} />
      </main>
    );
  }

  const { clan, events, members } = query.data;

  return (
    <main className="page-shell content-page">
      <div className="clan-detail-cover">
        <img src={clan.coverUrl} alt="" />
        <span className="eyebrow">{clan.category}</span>
      </div>

      <div className="clan-detail-heading">
        <div>
          <h1 className="display">{clan.name}</h1>

          <p>{clan.description}</p>

          <span className="subtle">
            <Users size={15} />
            {clan.membersCount} members ·{" "}
            {clan.isPrivate
              ? "Private"
              : "Open community"}
          </span>
        </div>

        <Button
          onClick={() => {
            if (!isAuthenticated) {
              const returnTo = `${window.location.pathname}${window.location.search}${window.location.hash}`;
              navigate(`/login?redirect=${encodeURIComponent(returnTo)}`);
              return;
            }
            join.mutate(
              { clanId },
              {
                onSuccess: () => {
                  void qc.invalidateQueries({
                    queryKey: getGetClanQueryKey(clanId),
                  });

                  void qc.invalidateQueries({
                    queryKey: getListClansQueryKey(),
                  });
                },
              },
            );
          }}
          disabled={join.isPending || clan.isJoined}
        >
          {clan.isJoined
            ? "You’re in"
            : join.isPending
              ? "Joining…"
              : "Join community"}
        </Button>
      </div>

      <section className="section-block">
        <SectionHeading title="Things we're doing" />

        {events?.length ? (
          <div className="event-grid">
            {events.map((e) => (
              <EventCard key={e.id} event={e} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No plans on the board yet"
            text="Keep an eye out for the next community meetup."
          />
        )}
      </section>

      <section className="section-block">
        <SectionHeading title="The people" />

        {members?.length ? (
          <div className="people-grid">
            {members.slice(0, 6).map((p) => (
              <PersonCard key={p.id} person={p} />
            ))}
          </div>
        ) : (
          <div className="inline-empty">
            Be one of the first to join.
          </div>
        )}
      </section>
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* CREATE CLAN                                                                */
/* -------------------------------------------------------------------------- */

export function CreateClanPage() {
  const create = useCreateClan();
  const [, setLocation] = useLocation();
  const qc = useQueryClient();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Creative");
  const [isPrivate, setPrivate] = useState(false);

  return (
    <main className="page-shell content-page narrow-page">
      <Link href="/clans" className="back-link">
        ← Communities
      </Link>

      <PageTitle
        eyebrow="MAKE A PLACE FOR YOUR PEOPLE"
        title="Start a community."
        description="Bring people together around something you love."
      />

      <form
        className="form-panel"
        onSubmit={(e) => {
          e.preventDefault();

          create.mutate(
            {
              data: {
                name,
                description,
                category,
                coverUrl: "/images/cafe-meetup.jpg",
                isPrivate,
              },
            },
            {
              onSuccess: (clan) => {
                void qc.invalidateQueries({
                  queryKey: getListClansQueryKey(),
                });

                setLocation(`/clans/${clan.id}`);
              },
            },
          );
        }}
      >
        <label>
          Community name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            minLength={2}
            required
            placeholder="Sunday sketch club"
          />
        </label>

        <label>
          What brings you together?
          <textarea
            value={description}
            onChange={(e) =>
              setDescription(e.target.value)
            }
            minLength={8}
            required
            placeholder="A little about the vibe, the people, and what you do."
          />
        </label>

        <label>
          Category
          <select
            value={category}
            onChange={(e) =>
              setCategory(e.target.value)
            }
          >
            {[
              "Creative",
              "Music",
              "Outdoors",
              "Food",
              "Wellness",
              "Books",
              "Other",
            ].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>

        <label className="check-label">
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(e) =>
              setPrivate(e.target.checked)
            }
          />
          Invite-only community
        </label>

        {create.isError && (
          <p className="form-error">
            Couldn't create this community. Please try
            again.
          </p>
        )}

        <Button disabled={create.isPending}>
          {create.isPending
            ? "Creating…"
            : "Create community"}
        </Button>
      </form>
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* PLANS                                                                      */
/* -------------------------------------------------------------------------- */

export function PlansPage() {
  const plans = useListPlans();
  const join = useJoinPlan();
  const qc = useQueryClient();

  const [joinedIds, setJoinedIds] = useState<string[]>([]);

  return (
    <main className="page-shell content-page narrow-page">
      <PageTitle
        eyebrow="MAKE IT HAPPEN"
        title="Plans start here."
        description="Put something on the calendar. Your people can join."
        action={
          <Link
            href="/plans/create"
            className="button button-dark"
          >
            <Plus size={16} />
            Create a plan
          </Link>
        }
      />

      {plans.isLoading ? (
        <LoadingRows />
      ) : plans.isError ? (
        <ErrorState retry={() => void plans.refetch()} />
      ) : plans.data?.length ? (
        plans.data.map((plan) => {
          const joined =
            plan.isJoined || joinedIds.includes(plan.id);

          return (
            <PlanRow
              key={plan.id}
              plan={plan}
              action={
                <Button
                  variant="light"
                  disabled={join.isPending || joined}
                  onClick={() =>
                    join.mutate(
                      { planId: plan.id },
                      {
                        onSuccess: () => {
                          setJoinedIds((current) =>
                            current.includes(plan.id)
                              ? current
                              : [...current, plan.id],
                          );

                          void qc.invalidateQueries({
                            queryKey:
                              getListPlansQueryKey(),
                          });

                          void qc.invalidateQueries({
                            queryKey:
                              getGetBuddiesQueryKey(),
                          });
                        },
                      },
                    )
                  }
                >
                  {joined
                    ? "Joined"
                    : join.isPending
                      ? "Joining…"
                      : "Join plan"}
                </Button>
              }
            />
          );
        })
      ) : (
        <EmptyState
          title="No plans yet"
          text="Start with a walk, a gallery, or a spontaneous Tuesday."
          href="/plans/create"
          cta="Make the first plan"
        />
      )}
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* CREATE PLAN                                                                */
/* -------------------------------------------------------------------------- */

export function CreatePlanPage() {
  const create = useCreatePlan();
  const [, setLocation] = useLocation();
  const qc = useQueryClient();

  const [title, setTitle] = useState("");
  const [description, setDescription] =
    useState("");
  const [startsAt, setStartsAt] = useState("");
  const [location, setPlanLocation] = useState("");
  const [maxPeople, setMaxPeople] = useState(6);
  const [selected, setSelected] = useState<string[]>(
    [],
  );

  return (
    <main className="page-shell content-page narrow-page">
      <Link href="/plans" className="back-link">
        ← Plans
      </Link>

      <PageTitle
        eyebrow="GET THE GROUP CHAT MOVING"
        title="Put it out there."
        description="A plan is better when there's room for one more."
      />

      <form
        className="form-panel"
        onSubmit={(e) => {
          e.preventDefault();

          create.mutate(
            {
              data: {
                title,
                description,
                startsAt: new Date(
                  startsAt,
                ).toISOString(),
                location,
                maxPeople: Number(maxPeople),
                interests: selected,
              },
            },
            {
              onSuccess: () => {
                void qc.invalidateQueries({
                  queryKey: getListPlansQueryKey(),
                });

                void qc.invalidateQueries({
                  queryKey: getGetBuddiesQueryKey(),
                });

                setLocation("/plans");
              },
            },
          );
        }}
      >
        <label>
          What's the plan?
          <input
            required
            minLength={2}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Sunset walk by the water"
          />
        </label>

        <label>
          Details
          <textarea
            value={description}
            onChange={(e) =>
              setDescription(e.target.value)
            }
            placeholder="The lowdown, the vibe, what to bring."
          />
        </label>

        <div className="form-two">
          <label>
            When
            <input
              type="datetime-local"
              required
              value={startsAt}
              onChange={(e) =>
                setStartsAt(e.target.value)
              }
            />
          </label>

          <label>
            Where
            <input
              required
              minLength={2}
              value={location}
              onChange={(e) =>
                setPlanLocation(e.target.value)
              }
              placeholder="Meet at…"
            />
          </label>
        </div>

        <label>
          How many people?
          <input
            type="number"
            min={2}
            max={50}
            value={maxPeople}
            onChange={(e) =>
              setMaxPeople(Number(e.target.value))
            }
          />
        </label>

        <div>
          <span className="field-label">
            The interests behind it
          </span>

          <div className="choice-wrap">
            {interests.map((i) => (
              <button
                type="button"
                className={`filter-chip ${
                  selected.includes(i) ? "selected" : ""
                }`}
                key={i}
                onClick={() =>
                  setSelected(
                    selected.includes(i)
                      ? selected.filter(
                          (x) => x !== i,
                        )
                      : [...selected, i],
                  )
                }
              >
                {i}
              </button>
            ))}
          </div>
        </div>

        {create.isError && (
          <p className="form-error">
            We couldn't save that plan. Try again.
          </p>
        )}

        <Button disabled={create.isPending}>
          {create.isPending
            ? "Posting…"
            : "Post the plan"}
        </Button>
      </form>
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* MESSAGES                                                                    */
/* -------------------------------------------------------------------------- */

export function MessagesPage() {
  const list = useListConversations();
  const [active, setActive] = useState("");

  const selected =
    active || list.data?.[0]?.person.id || "";

  const conversation = useGetConversation(selected, {
    query: {
      enabled: !!selected,
      queryKey: getGetConversationQueryKey(selected),
    },
  });

  const send = useSendMessage();
  const [body, setBody] = useState("");
  const qc = useQueryClient();

  return (
    <main className="page-shell content-page">
      <PageTitle
        eyebrow="A LITTLE BACK AND FORTH"
        title="Messages."
        description="Make the plan. Keep the good conversation going."
      />

      {list.isLoading ? (
        <LoadingRows />
      ) : list.isError ? (
        <ErrorState retry={() => void list.refetch()} />
      ) : list.data?.length ? (
        <div className="message-layout">
          <aside className="conversation-list">
            {list.data.map((item) => (
              <button
                className={`conversation-item ${
                  selected === item.person.id
                    ? "active"
                    : ""
                }`}
                key={item.person.id}
                onClick={() =>
                  setActive(item.person.id)
                }
              >
                <Avatar person={item.person} />

                <span>
                  <strong>{item.person.name}</strong>
                  <small>{item.lastMessage}</small>
                </span>

                {item.unreadCount > 0 && (
                  <i>{item.unreadCount}</i>
                )}
              </button>
            ))}
          </aside>

          <section className="chat-panel">
            {conversation.isLoading ? (
              <LoadingRows />
            ) : (
              conversation.data && (
                <>
                  <header>
                    <Avatar
                      person={conversation.data.person}
                    />

                    <strong>
                      {conversation.data.person.name}
                    </strong>

                    <Link
                      href={`/users/${conversation.data.person.id}`}
                      className="text-link"
                    >
                      View profile
                    </Link>
                  </header>

                  <div className="chat-messages">
                    {conversation.data.messages.map(
                      (m) => (
                        <div
                          key={m.id}
                          className={`chat-bubble ${
                            m.isMine ? "mine" : ""
                          }`}
                        >
                          <p>{m.body}</p>

                          <time>
                            {new Date(
                              m.sentAt,
                            ).toLocaleTimeString([], {
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </time>
                        </div>
                      ),
                    )}
                  </div>

                  <form
                    className="chat-compose"
                    onSubmit={(e) => {
                      e.preventDefault();

                      if (!body.trim()) return;

                      send.mutate(
                        {
                          data: {
                            personId: selected,
                            body: body.trim(),
                          },
                        },
                        {
                          onSuccess: () => {
                            setBody("");

                            void qc.invalidateQueries({
                              queryKey:
                                getGetConversationQueryKey(
                                  selected,
                                ),
                            });

                            void qc.invalidateQueries({
                              queryKey:
                                getListConversationsQueryKey(),
                            });
                          },
                        },
                      );
                    }}
                  >
                    <input
                      aria-label="Message"
                      value={body}
                      onChange={(e) =>
                        setBody(e.target.value)
                      }
                      placeholder="Write something…"
                    />

                    <button
                      aria-label="Send message"
                      className="send-button"
                      disabled={
                        send.isPending || !body.trim()
                      }
                    >
                      <Send size={17} />
                    </button>
                  </form>
                </>
              )
            )}
          </section>
        </div>
      ) : (
        <EmptyState
          title="Your inbox is wide open"
          text="Meet someone new and make a plan together."
          href="/buddies/discover"
          cta="Find your people"
        />
      )}
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* NOTIFICATIONS                                                               */
/* -------------------------------------------------------------------------- */

export function NotificationsPage() {
  const query = useListNotifications();
  const update = useUpdateNotification();
  const qc = useQueryClient();

  return (
    <main className="page-shell content-page narrow-page">
      <PageTitle
        eyebrow="WHAT'S NEW"
        title="Your updates."
        description="The little things that keep a plan moving."
      />

      {query.isLoading ? (
        <LoadingRows />
      ) : query.isError ? (
        <ErrorState retry={() => void query.refetch()} />
      ) : query.data?.length ? (
        <div className="notification-list">
          {query.data.map((n) => (
            <article
              key={n.id}
              className={`notification-item ${
                n.isRead ? "" : "unread"
              }`}
            >
              <span className="notification-dot" />

              <div>
                <p>{n.message}</p>

                <small>
                  {new Date(
                    n.createdAt,
                  ).toLocaleString()}
                </small>

                <div className="notification-actions">
                  {n.personId && (
                    <Link
                      href={`/users/${n.personId}`}
                      className="text-link"
                    >
                      View person
                    </Link>
                  )}

                  {n.eventId && (
                    <Link
                      href={`/events/${n.eventId}`}
                      className="text-link"
                    >
                      View event
                    </Link>
                  )}

                  {!n.isRead && (
                    <button
                      className="text-link"
                      onClick={() =>
                        update.mutate(
                          {
                            notificationId: n.id,
                            data: {
                              isRead: true,
                            },
                          },
                          {
                            onSuccess: () =>
                              qc.invalidateQueries({
                                queryKey:
                                  getListNotificationsQueryKey(),
                              }),
                          },
                        )
                      }
                    >
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState
          title="You're all caught up"
          text="When something happens, you'll find it here."
        />
      )}
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* SEARCH                                                                     */
/* -------------------------------------------------------------------------- */

export function SearchPage() {
  const [q, setQ] = useState("");

  const params = useMemo(
    () => ({
      q: q.trim(),
    }),
    [q],
  );

  const query = useSearchAmigo(params, {
    query: {
      enabled: q.trim().length > 0,
      queryKey: getSearchAmigoQueryKey(params),
    },
  });

  return (
    <main className="page-shell content-page">
      <PageTitle
        eyebrow="SEARCH AMIGO"
        title="Follow a little curiosity."
        description="Find people, events, or communities."
      />

      <label className="search-box">
        <Search size={20} />

        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder='Try “live music”, “hiking”, or a name'
          aria-label="Search Amigo"
        />
      </label>

      {!q.trim() ? (
        <div className="search-hint">
          <span>Try something you love.</span>

          <div className="tag-row">
            {[
              "Live music",
              "Hiking",
              "Coffee",
              "Drawing",
            ].map((term) => (
              <button
                className="tag"
                key={term}
                onClick={() => setQ(term)}
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      ) : query.isLoading ? (
        <LoadingRows />
      ) : query.isError ? (
        <ErrorState retry={() => void query.refetch()} />
      ) : (
        query.data && (
          <>
            {query.data.events?.length > 0 && (
              <section className="section-block">
                <SectionHeading title="Events" />

                <div className="event-grid">
                  {query.data.events.map((e) => (
                    <EventCard key={e.id} event={e} />
                  ))}
                </div>
              </section>
            )}

            {query.data.people?.length > 0 && (
              <section className="section-block">
                <SectionHeading title="People" />

                <div className="people-grid">
                  {query.data.people.map((p) => (
                    <PersonCard
                      key={p.id}
                      person={p}
                    />
                  ))}
                </div>
              </section>
            )}

            {query.data.clans?.length > 0 && (
              <section className="section-block">
                <SectionHeading title="Communities" />

                <div className="clan-grid">
                  {query.data.clans.map((c) => (
                    <ClanCard
                      key={c.id}
                      clan={c}
                    />
                  ))}
                </div>
              </section>
            )}

            {!query.data.events?.length &&
              !query.data.people?.length &&
              !query.data.clans?.length && (
                <EmptyState
                  title="No matches this time"
                  text="Try a broader search or a different word."
                />
              )}
          </>
        )
      )}
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* SETTINGS                                                                    */
/* -------------------------------------------------------------------------- */

export function SettingsPage() {
  const query = useGetSettings();
  const update = useUpdateSettings();
  const qc = useQueryClient();

  if (query.isLoading) {
    return (
      <main className="page-shell content-page">
        <LoadingRows />
      </main>
    );
  }

  if (query.isError || !query.data) {
    return (
      <main className="page-shell content-page">
        <ErrorState retry={() => void query.refetch()} />
      </main>
    );
  }

  const settings = query.data;

  const set = (value: SettingsUpdate) =>
    update.mutate(
      { data: value },
      {
        onSuccess: () =>
          qc.invalidateQueries({
            queryKey: getGetSettingsQueryKey(),
          }),
      },
    );

  return (
    <main className="page-shell content-page narrow-page">
      <PageTitle
        eyebrow="MAKE AMIGO YOURS"
        title="Settings."
        description="You're in control of how you show up."
      />

      <div className="settings-list">
        <label className="setting-row">
          <span>
            <strong>Discovery radius</strong>
            <small>
              How far away should we look?
            </small>
          </span>

          <select
            value={settings.discoveryRadius}
            onChange={(e) =>
              set({
                discoveryRadius: Number(
                  e.target.value,
                ),
              })
            }
          >
            {[5, 10, 20, 30, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n} km
              </option>
            ))}
          </select>
        </label>

        <label className="setting-row">
          <span>
            <strong>Profile visibility</strong>
            <small>
              Who can find your profile?
            </small>
          </span>

          <select
            value={settings.profileVisibility}
            onChange={(e) =>
              set({
                profileVisibility:
                  e.target.value as SettingsUpdate["profileVisibility"],
              })
            }
          >
            <option value="everyone">
              Everyone
            </option>
            <option value="buddies">
              Connections
            </option>
            <option value="hidden">
              Hidden
            </option>
          </select>
        </label>

        <Toggle
          title="Show my distance"
          description="Let people nearby know how far away you are."
          checked={settings.showDistance}
          onChange={(v) =>
            set({ showDistance: v })
          }
        />

        <Toggle
          title="Event updates"
          description="Hear when something's happening around you."
          checked={settings.eventNotifications}
          onChange={(v) =>
            set({ eventNotifications: v })
          }
        />

        <Toggle
          title="Message notifications"
          description="Know when someone gets back to you."
          checked={settings.messageNotifications}
          onChange={(v) =>
            set({ messageNotifications: v })
          }
        />
      </div>

      {update.isPending && (
        <span className="save-note">
          Saving your preferences…
        </span>
      )}
    </main>
  );
}

function Toggle({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="setting-row">
      <span>
        <strong>{title}</strong>
        <small>{description}</small>
      </span>

      <input
        className="toggle-input"
        type="checkbox"
        checked={checked}
        onChange={(e) =>
          onChange(e.target.checked)
        }
      />
    </label>
  );
}

/* -------------------------------------------------------------------------- */
/* ONBOARDING                                                                 */
/* -------------------------------------------------------------------------- */

export function InterestsPage() {
  const [, navigate] = useLocation();
  const [selected, setSelected] = useState<InterestSelection[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        const data = await amigoApi<InterestSelection[] | { interests: InterestSelection[] }>("/api/interests");
        setSelected(Array.isArray(data) ? data : data.interests ?? []);
      } catch (err) {
        setError(getApiError(err, "Unable to load your interests."));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const toggle = (interest: InterestSelection) => {
    setSelected((current) => {
      const exists = current.some(
        (item) => item.category === interest.category && item.tag === interest.tag,
      );

      if (exists) {
        return current.filter(
          (item) => !(item.category === interest.category && item.tag === interest.tag),
        );
      }

      if (current.length >= 20) return current;
      return [...current, interest];
    });
  };

  const save = async () => {
    if (selected.length === 0) {
      setError("Pick at least one interest so we can understand your taste.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      await amigoApi("/api/interests", {
        method: "PUT",
        body: JSON.stringify({ interests: selected }),
      });
      navigate("/taste-profile");
    } catch (err) {
      setError(getApiError(err, "We couldn't save your interests."));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <main className="page-shell content-page"><LoadingRows count={5} /></main>;
  }

  return (
    <main className="page-shell content-page narrow-page">
      <SetupProgress current={2} />

      <span className="eyebrow">YOUR INTEREST FINGERPRINT</span>
      <h1 className="display">
        Pick what makes you
        <br />
        <em>you.</em>
      </h1>
      <p className="max-w-2xl">
        These interests form the base layer of your Amigo taste profile. Choose the things you genuinely enjoy.
      </p>

      <div className="mt-8 space-y-8">
        {INTEREST_GROUPS.map((group) => (
          <section key={group.category}>
            <div className="mb-3 flex items-end justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[#202942]">{group.label}</h2>
                <p className="mt-1 text-sm text-[#69738d]">{group.description}</p>
              </div>
              <span className="text-xs font-bold uppercase tracking-[0.14em] text-black/35">
                {selected.filter((item) => item.category === group.category).length}
              </span>
            </div>

            <div className="choice-wrap">
              {group.items.map((item) => {
                const active = selected.some(
                  (interest) => interest.category === group.category && interest.tag === item.tag,
                );

                return (
                  <button
                    type="button"
                    key={`${group.category}-${item.tag}`}
                    className={`filter-chip ${active ? "selected" : ""}`}
                    onClick={() => toggle({ category: group.category, tag: item.tag })}
                  >
                    {active && <Check size={14} />}
                    {item.label}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <div className="mt-8 flex flex-col gap-3 border-t border-black/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-sm text-[#69738d]">{selected.length}/20 interests selected</span>
        <button type="button" className="button button-dark" disabled={saving || selected.length === 0} onClick={() => void save()}>
          {saving ? "Saving…" : "Continue to taste profile"}
          {!saving && <ArrowRight size={16} />}
        </button>
      </div>

      {error && <p className="form-error mt-4">{error}</p>}
    </main>
  );
}

export function TasteProfilePage() {
  const [, navigate] = useLocation();
  const [questions, setQuestions] = useState<TasteQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [profile, setProfile] = useState<TasteProfile | null>(null);
  const [current, setCurrent] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void (async () => {
      try {
        const [questionData, profileData] = await Promise.all([
          amigoApi<TasteQuestion[] | { questions: TasteQuestion[] }>("/api/taste-profile/questions"),
          amigoApi<TasteProfile>("/api/taste-profile"),
        ]);

        setQuestions(Array.isArray(questionData) ? questionData : questionData.questions ?? []);
        setProfile(profileData);
      } catch (err) {
        setError(getApiError(err, "Unable to load your taste profile."));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const question = questions[current];
  const selectedOption = question ? answers[String(question.id)] : undefined;
  const progress = questions.length ? ((current + 1) / questions.length) * 100 : 0;

  const choose = (optionId: string) => {
    if (!question) return;
    setAnswers((currentAnswers) => ({
      ...currentAnswers,
      [String(question.id)]: optionId,
    }));
  };

  const submit = async () => {
    const unanswered = questions.find((item) => !answers[String(item.id)]);
    if (unanswered) {
      const index = questions.findIndex((item) => item.id === unanswered.id);
      setCurrent(index);
      setError("Answer every question so we can build a reliable taste fingerprint.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const payload = {
        answers: questions.map((item) => ({
          questionId: item.id,
          optionId: answers[String(item.id)],
        })),
      };

      await amigoApi("/api/taste-profile/generate", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const generated = await amigoApi<TasteProfile>("/api/taste-profile");
      setProfile(generated);
    } catch (err) {
      setError(getApiError(err, "We couldn't generate your taste profile."));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <main className="page-shell content-page"><LoadingRows count={5} /></main>;
  }

  if (profile?.initialized && !questions.length) {
    return <TasteProfileResult profile={profile} onContinue={() => navigate("/explore")} />;
  }

  if (profile?.initialized && Object.keys(answers).length === questions.length) {
    return <TasteProfileResult profile={profile} onContinue={() => navigate("/explore")} />;
  }

  return (
    <main className="page-shell content-page narrow-page">
      <SetupProgress current={3} />

      <div className="mb-8 flex items-center justify-between gap-4">
        <div>
          <span className="eyebrow">TASTE PROFILE</span>
          <p className="mt-2 text-sm text-[#69738d]">
            Question {Math.min(current + 1, questions.length)} of {questions.length}
          </p>
        </div>
        <span className="text-sm font-semibold text-[#202942]">{Math.round(progress)}%</span>
      </div>

      <div className="mb-8 h-2 overflow-hidden rounded-full bg-black/10">
        <div className="h-full rounded-full bg-[#ff6545] transition-all duration-500" style={{ width: `${progress}%` }} />
      </div>

      {question ? (
        <section className="rounded-[2rem] border border-black/10 bg-white/75 p-6 shadow-[0_25px_80px_rgba(32,41,66,0.08)] md:p-10">
          <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#b52848]">
            {question.category ?? "A LITTLE ABOUT YOU"}
          </span>

          <h1 className="display mt-4 text-4xl md:text-5xl">{question.question}</h1>

          <div className="mt-8 grid gap-3">
            {(question.options ?? []).map((option) => {
              const active = String(option.id) === String(selectedOption);

              return (
                <button
                  type="button"
                  key={String(option.id)}
                  onClick={() => choose(String(option.id))}
                  className={`flex items-center justify-between rounded-2xl border px-5 py-4 text-left transition ${
                    active
                      ? "border-[#ff6545] bg-[#ff6545]/10 text-[#202942]"
                      : "border-black/10 bg-white hover:border-[#ff6545]/50 hover:bg-[#ff6545]/5"
                  }`}
                >
                  <span className="font-medium">{option.text}</span>
                  {active && <Check size={18} className="text-[#ff6545]" />}
                </button>
              );
            })}
          </div>

          <div className="mt-8 flex items-center justify-between gap-3">
            <button
              type="button"
              className="button button-light"
              disabled={current === 0}
              onClick={() => setCurrent((value) => Math.max(0, value - 1))}
            >
              <ChevronLeft size={16} />
              Back
            </button>

            {current < questions.length - 1 ? (
              <button
                type="button"
                className="button button-dark"
                disabled={!selectedOption}
                onClick={() => setCurrent((value) => Math.min(questions.length - 1, value + 1))}
              >
                Next
                <ChevronRight size={16} />
              </button>
            ) : (
              <button
                type="button"
                className="button button-dark"
                disabled={submitting || !selectedOption}
                onClick={() => void submit()}
              >
                {submitting ? "Building your fingerprint…" : "Build my profile"}
                {!submitting && <Sparkles size={16} />}
              </button>
            )}
          </div>
        </section>
      ) : (
        <div className="rounded-[2rem] border border-black/10 bg-white p-8 text-center">
          <Sparkles className="mx-auto mb-4 text-[#ff6545]" size={30} />
          <h1 className="display text-4xl">You're ready.</h1>
          <p className="mx-auto mt-3 max-w-md text-[#69738d]">
            Your question set is empty. You can still continue and build the profile when questions are available.
          </p>
          <button type="button" className="button button-dark mt-6" onClick={() => navigate("/explore")}>
            Continue to Amigo
            <ArrowRight size={16} />
          </button>
        </div>
      )}

      {error && <p className="form-error mt-4">{error}</p>}
    </main>
  );
}

function TasteProfileResult({
  profile,
  onContinue,
}: {
  profile: TasteProfile;
  onContinue: () => void;
}) {
  const dimensions = Object.entries(profile.dimensions ?? {});
  const tags = Object.entries(profile.tags ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 8);

  return (
    <main className="page-shell content-page narrow-page">
      <SetupProgress current={3} />

      <div className="text-center">
        <span className="eyebrow">YOUR AMIGO FINGERPRINT</span>
        <h1 className="display mt-3">
          This feels like
          <br />
          <em>you.</em>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-[#69738d]">
          We'll use this profile as your default taste signal and adjust it as you interact with different events.
        </p>
      </div>

      <section className="mt-10 rounded-[2rem] border border-black/10 bg-white p-6 shadow-[0_25px_80px_rgba(32,41,66,0.08)] md:p-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#b52848]">SIGNALS</span>
            <h2 className="mt-1 text-2xl font-semibold text-[#202942]">Your strongest dimensions</h2>
          </div>
          <Sparkles className="text-[#ff6545]" size={24} />
        </div>

        <div className="space-y-5">
          {dimensions.map(([dimension, value]) => {
            const normalized = Math.max(0, Math.min(100, Number(value) * 100));
            return (
              <div key={dimension}>
                <div className="mb-2 flex justify-between gap-4 text-sm">
                  <span className="font-semibold text-[#202942]">{formatEnum(dimension)}</span>
                  <span className="text-[#69738d]">{Math.round(normalized)}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-black/10">
                  <div className="h-full rounded-full bg-[#ff6545]" style={{ width: `${normalized}%` }} />
                </div>
              </div>
            );
          })}
        </div>

        {!!tags.length && (
          <div className="mt-8 border-t border-black/10 pt-6">
            <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#b52848]">TOP TAG SIGNALS</span>
            <div className="tag-row mt-3">
              {tags.map(([tag, value]) => (
                <span className="tag" key={tag}>
                  {formatEnum(tag)} · {Math.round(value * 100)}%
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      <div className="mt-8 flex justify-end">
        <button type="button" className="button button-dark" onClick={onContinue}>
          Enter Amigo
          <ArrowRight size={16} />
        </button>
      </div>
    </main>
  );
}

function SetupProgress({ current }: { current: number }) {
  const steps = ["Profile", "Interests", "Taste"];

  return (
    <div className="mb-10 grid grid-cols-3 gap-2">
      {steps.map((step, index) => {
        const number = index + 1;
        const active = number <= current;

        return (
          <div key={step} className="flex items-center gap-2">
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                active ? "bg-[#ff6545] text-white" : "bg-black/10 text-black/40"
              }`}
            >
              {number}
            </span>
            <span className={`hidden text-xs font-semibold sm:block ${active ? "text-[#202942]" : "text-black/35"}`}>
              {step}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* AUTH SHARED COMPONENTS                                                     */
/* -------------------------------------------------------------------------- */

function AuthField({
  label,
  type = "text",
  value,
  onChange,
  placeholder,
  autoComplete,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoComplete?: string;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-[11px] font-bold uppercase tracking-[0.16em] text-black/45">
        {label}
      </span>

      <input
        type={type}
        value={value}
        onChange={(event) =>
          onChange(event.target.value)
        }
        placeholder={placeholder}
        autoComplete={autoComplete}
        className="w-full rounded-2xl border border-black/10 bg-white px-5 py-4 text-[15px] text-[#202942] outline-none transition placeholder:text-black/25 focus:border-[#ff6545] focus:ring-4 focus:ring-[#ff6545]/10"
      />
    </label>
  );
}

function AuthLayout({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
}) {
  const [, navigate] = useLocation();

  return (
    <main className="min-h-screen bg-[#f7f4ee] px-5 py-6 md:px-8">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-6xl flex-col">
        <button
          type="button"
          onClick={() => navigate("/")}
          className="flex w-fit items-center gap-2"
          aria-label="Go to Amigo home"
        >
          <span className="h-3 w-3 rounded-full bg-[#ff6545]" />

          <span className="text-xl font-bold tracking-[-0.055em]">
            amigo
          </span>
        </button>

        <div className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-md">
            <div className="mb-8">
              <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.22em] text-[#b52848]">
                {eyebrow}
              </p>

              <h1 className="display text-5xl leading-[0.95] tracking-[-0.055em] text-[#202942] md:text-6xl">
                {title}
              </h1>

              <p className="mt-5 text-[15px] leading-7 text-[#69738d]">
                {description}
              </p>
            </div>

            {children}
          </div>
        </div>
      </div>
    </main>
  );
}

/* -------------------------------------------------------------------------- */
/* LOGIN                                                                      */
/* -------------------------------------------------------------------------- */

export function LoginEntry() {
  const [, navigate] = useLocation();
  const { login } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setError("");

    if (!email.trim() || !password) {
      setError(
        "Please enter your email and password.",
      );
      return;
    }

    setLoading(true);

    try {
      await login({
        email: email.trim(),
        password,
      });

      const params = new URLSearchParams(
        window.location.search,
      );

      const redirect = params.get("redirect");

      navigate(
        redirect && redirect.startsWith("/") && !redirect.startsWith("//")
          ? redirect
          : "/",
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to sign in. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      eyebrow="WELCOME BACK"
      title="Good to see you."
      description="Sign in and get back to finding people, plans and things worth showing up for."
    >
      <form
        onSubmit={handleSubmit}
        className="space-y-5"
      >
        <AuthField
          label="Email"
          type="email"
          value={email}
          onChange={setEmail}
          placeholder="you@example.com"
          autoComplete="email"
        />

        <AuthField
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          placeholder="Your password"
          autoComplete="current-password"
        />

        {error && (
          <div className="rounded-2xl border border-[#b52848]/10 bg-[#b52848]/5 px-4 py-3 text-sm leading-6 text-[#b52848]">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-between rounded-full bg-[#202942] px-6 py-4 text-sm font-semibold text-white transition hover:bg-[#2c3653] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              Signing in
              <Loader2
                size={17}
                className="animate-spin"
              />
            </>
          ) : (
            <>
              Sign in
              <ArrowRight size={17} />
            </>
          )}
        </button>

        <p className="pt-2 text-center text-sm text-black/45">
          New to Amigo?{" "}
          <Link
            href="/signup"
            className="font-semibold text-[#202942] transition hover:text-[#b52848]"
          >
            Create an account
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}

/* -------------------------------------------------------------------------- */
/* SIGNUP                                                                     */
/* -------------------------------------------------------------------------- */

export function SignupEntry() {
  const [, navigate] = useLocation();
  const { signup } = useAuth();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [userName, setUserName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setError("");

    if (
      !firstName.trim() ||
      !lastName.trim() ||
      !userName.trim() ||
      !email.trim() ||
      !password
    ) {
      setError("Please complete all fields.");
      return;
    }

    if (password.length < 8) {
      setError(
        "Password must contain at least 8 characters.",
      );
      return;
    }

    setLoading(true);

    try {
      await signup({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        userName: userName.trim(),
        email: email.trim(),
        password,
      });

      navigate("/profile/setup");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create your account. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      eyebrow="START YOUR AMIGO"
      title="Make room for more."
      description="Create your account first. Then we'll learn what kind of people, places and plans feel like you."
    >
      <form
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <div className="grid grid-cols-2 gap-3">
          <AuthField
            label="First name"
            value={firstName}
            onChange={setFirstName}
            placeholder="Aarav"
            autoComplete="given-name"
          />

          <AuthField
            label="Last name"
            value={lastName}
            onChange={setLastName}
            placeholder="Mehta"
            autoComplete="family-name"
          />
        </div>

        <AuthField
          label="Username"
          value={userName}
          onChange={setUserName}
          placeholder="aarav"
          autoComplete="username"
        />

        <AuthField
          label="Email"
          type="email"
          value={email}
          onChange={setEmail}
          placeholder="you@example.com"
          autoComplete="email"
        />

        <AuthField
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          placeholder="At least 8 characters"
          autoComplete="new-password"
        />

        {error && (
          <div className="rounded-2xl border border-[#b52848]/10 bg-[#b52848]/5 px-4 py-3 text-sm leading-6 text-[#b52848]">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-2 flex w-full items-center justify-between rounded-full bg-[#202942] px-6 py-4 text-sm font-semibold text-white transition hover:bg-[#2c3653] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              Creating account
              <Loader2
                size={17}
                className="animate-spin"
              />
            </>
          ) : (
            <>
              Continue
              <ArrowRight size={17} />
            </>
          )}
        </button>

        <p className="pt-2 text-center text-sm text-black/45">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-[#202942] transition hover:text-[#b52848]"
          >
            Sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
}

/* -------------------------------------------------------------------------- */
/* NOT FOUND                                                                  */
/* -------------------------------------------------------------------------- */

export function NotFoundPage() {
  return (
    <main className="page-shell content-page">
      <PageTitle
        eyebrow="NO PLANS HERE"
        title="This page wandered off."
        description="Let's get you back to the good stuff."
        action={
          <Link
            className="button button-dark"
            href="/"
          >
            Back home
          </Link>
        }
      />
    </main>
  );
}