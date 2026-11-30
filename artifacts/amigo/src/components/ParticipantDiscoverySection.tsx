import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  ArrowDownWideNarrow,
  Check,
  Clock3,
  Filter,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import {
  getGetBuddiesQueryKey,
  getListConversationsQueryKey,
  getListNotificationsQueryKey,
  useCreateConnection,
  useGetBuddies,
  useRespondToConnection,
} from "@workspace/api-client-react";
import { toast } from "sonner";

import type { EventParticipantDTO } from "../api/eventApi";
import { useAuth } from "../auth/AuthProvider";
import {
  useEventBuddyRecommendations,
  useEventParticipants,
  type BuddyRecommendationItem,
} from "../hooks/use-events";
import { normalizeBuddiesFeed } from "../lib/notifications";
import { Avatar, EmptyState, ErrorState, LoadingRows } from "./amigo-ui";

type SortOption =
  | "recent"
  | "taste_match"
  | "nearest"
  | "shared_interests";

const PAGE_SIZE = 6;

function parseDistanceKm(distance: string | null | undefined): number | null {
  if (!distance) return null;
  const match = /([\d.]+)\s*(km|m)?/i.exec(distance.trim());
  if (!match) return null;
  const numeric = Number(match[1]);
  if (!Number.isFinite(numeric)) return null;
  const unit = match[2]?.toLowerCase();
  return unit === "m" ? numeric / 1000 : numeric;
}

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

type EnrichedParticipant = EventParticipantDTO & {
  matchScore: number | null;
  matchRank: number | null;
  sharedInterests: string[];
  displayDistance: string | null;
};

export function ParticipantDiscoverySection({
  eventId,
  eventTitle,
  eventCity,
  eventTags = [],
  initialParticipants = [],
  isCapacityFull = false,
}: {
  eventId: string;
  eventTitle: string;
  eventCity?: string;
  eventTags?: string[];
  initialParticipants?: EventParticipantDTO[];
  isCapacityFull?: boolean;
}) {
  const { user, isAuthenticated } = useAuth();
  const qc = useQueryClient();
  const isAdminViewer = user?.role === "ADMIN";

  const [sortBy, setSortBy] = useState<SortOption>("recent");
  const [locationSearch, setLocationSearch] = useState("");
  const [selectedInterest, setSelectedInterest] = useState("");
  const [minCompatibility, setMinCompatibility] = useState<number>(0);
  const [genderFilter, setGenderFilter] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sentBuddyIds, setSentBuddyIds] = useState<string[]>([]);

  const debouncedLocationSearch = useDebouncedValue(locationSearch, 300);

  // 1. Always load confirmed participants first (lightweight, cached via React Query)
  const participantsQuery = useEventParticipants(eventId, Boolean(eventId));

  // 2. Load current user's connections/requests to show Already Amigos / Request Sent / Accept Request
  const buddiesQuery = useGetBuddies({
    query: {
      queryKey: getGetBuddiesQueryKey(),
      enabled: isAuthenticated && !isAdminViewer,
    },
  });
  const createConnectionMutation = useCreateConnection();
  const respondConnectionMutation = useRespondToConnection();

  const buddiesFeed = useMemo(
    () => normalizeBuddiesFeed(buddiesQuery.data),
    [buddiesQuery.data],
  );
  const connectionIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of buddiesFeed.connections) {
      const rec = c as unknown as Record<string, unknown>;
      // Add all plausible ID fields so attendee userId always matches
      if (rec.id) ids.add(String(rec.id));
      if (rec.userId) ids.add(String(rec.userId));
      if (rec.personId) ids.add(String(rec.personId));
      if (rec.connectedUserId) ids.add(String(rec.connectedUserId));
    }
    return ids;
  }, [buddiesFeed.connections]);
  const incomingRequestIds = useMemo(() => {
    const ids = new Set<string>();
    for (const r of buddiesFeed.requests) {
      const rec = r as unknown as Record<string, unknown>;
      if (rec.id) ids.add(String(rec.id));
      if (rec.userId) ids.add(String(rec.userId));
      if (rec.senderId) ids.add(String(rec.senderId));
    }
    return ids;
  }, [buddiesFeed.requests]);
  const outgoingRequestIds = useMemo(
    () =>
      new Set([
        ...buddiesFeed.outgoingRequests.map((r) => String(r.id)),
        ...sentBuddyIds,
      ]),
    [buddiesFeed.outgoingRequests, sentBuddyIds],
  );

  // 2. Only call recommendation API when "Highest Taste Match" is selected
  const wantsTasteMatch = sortBy === "taste_match" && !isCapacityFull;
  const recommendationsQuery = useEventBuddyRecommendations(
    eventId,
    wantsTasteMatch && isAuthenticated,
  );

  // Use confirmed participants from API, falling back to detail.participants if needed
  const rawParticipants = useMemo(() => {
    const list = participantsQuery.data?.length
      ? participantsQuery.data
      : initialParticipants;
    // Exclude admin accounts and non-confirmed (PENDING / REJECTED) requests
    return list.filter((p) => {
      if (p.role?.toUpperCase() === "ADMIN") return false;
      const status = (p.participationStatus ?? p.registrationStatus ?? "GOING")
        .toString()
        .trim()
        .toUpperCase();
      return (
        status === "GOING" ||
        status === "ACCEPTED" ||
        status === "CONFIRMED" ||
        status === ""
      );
    });
  }, [participantsQuery.data, initialParticipants]);

  // Intersect recommendation results with confirmed participants only
  const recommendationByUserId = useMemo(() => {
    const map = new Map<string, BuddyRecommendationItem>();
    for (const buddy of recommendationsQuery.data?.buddies ?? []) {
      map.set(String(buddy.userId), buddy);
    }
    return map;
  }, [recommendationsQuery.data?.buddies]);

  const normalizedEventTags = useMemo(
    () => new Set(eventTags.map((t) => t.toLowerCase())),
    [eventTags],
  );

  const enrichedParticipants: EnrichedParticipant[] = useMemo(() => {
    return rawParticipants.map((p) => {
      const rec = recommendationByUserId.get(String(p.userId));
      const participantInterests = Array.isArray(p.interests) ? p.interests : [];
      const sharedFromEvent = participantInterests.filter((interest) =>
        normalizedEventTags.has(interest.toLowerCase()),
      );
      const sharedInterests = rec?.sharedInterests?.length
        ? rec.sharedInterests
        : sharedFromEvent;

      return {
        ...p,
        matchScore: typeof rec?.score === "number" ? Math.round(rec.score) : null,
        matchRank: typeof rec?.rank === "number" ? rec.rank : null,
        sharedInterests,
        displayDistance: rec?.distance ?? p.distance ?? null,
      };
    });
  }, [rawParticipants, recommendationByUserId, normalizedEventTags]);

  // Available interests & genders (only show gender filter if backend actually provides gender)
  const availableInterests = useMemo(() => {
    const set = new Set<string>();
    for (const p of enrichedParticipants) {
      for (const interest of p.interests ?? []) set.add(interest);
      for (const shared of p.sharedInterests) set.add(shared);
    }
    return Array.from(set).slice(0, 10);
  }, [enrichedParticipants]);

  const availableGenders = useMemo(() => {
    const set = new Set<string>();
    for (const p of enrichedParticipants) {
      if (p.gender?.trim()) set.add(p.gender.trim());
    }
    return Array.from(set);
  }, [enrichedParticipants]);

  // Apply filters & sorting
  const filteredAndSorted = useMemo(() => {
    const searchLower = debouncedLocationSearch.trim().toLowerCase();

    const filtered = enrichedParticipants.filter((p) => {
      if (searchLower) {
        const name = `${p.firstName ?? ""} ${p.lastName ?? ""} ${p.userName}`.toLowerCase();
        const loc = `${p.city ?? ""} ${p.location ?? ""}`.toLowerCase();
        if (!name.includes(searchLower) && !loc.includes(searchLower)) {
          return false;
        }
      }

      if (selectedInterest) {
        const allInterests = new Set([
          ...(p.interests ?? []).map((i) => i.toLowerCase()),
          ...p.sharedInterests.map((i) => i.toLowerCase()),
        ]);
        if (!allInterests.has(selectedInterest.toLowerCase())) {
          return false;
        }
      }

      if (minCompatibility > 0 && p.matchScore !== null) {
        if (p.matchScore < minCompatibility) return false;
      }

      if (genderFilter && p.gender?.toLowerCase() !== genderFilter.toLowerCase()) {
        return false;
      }

      return true;
    });

    const sorted = [...filtered];
    if (sortBy === "taste_match") {
      sorted.sort((a, b) => {
        if (a.matchScore !== null && b.matchScore !== null) {
          return b.matchScore - a.matchScore;
        }
        if (a.matchScore !== null) return -1;
        if (b.matchScore !== null) return 1;
        return 0;
      });
    } else if (sortBy === "nearest") {
      const eventCityLower = eventCity?.trim().toLowerCase() ?? "";
      sorted.sort((a, b) => {
        const distA = parseDistanceKm(a.displayDistance);
        const distB = parseDistanceKm(b.displayDistance);
        if (distA !== null && distB !== null) return distA - distB;
        if (distA !== null) return -1;
        if (distB !== null) return 1;
        const sameCityA =
          eventCityLower &&
          `${a.city ?? ""} ${a.location ?? ""}`.toLowerCase().includes(eventCityLower);
        const sameCityB =
          eventCityLower &&
          `${b.city ?? ""} ${b.location ?? ""}`.toLowerCase().includes(eventCityLower);
        if (sameCityA && !sameCityB) return -1;
        if (!sameCityA && sameCityB) return 1;
        return 0;
      });
    } else if (sortBy === "shared_interests") {
      sorted.sort(
        (a, b) => b.sharedInterests.length - a.sharedInterests.length,
      );
    } else {
      // Recently Joined (default)
      sorted.sort((a, b) => {
        const timeA = a.joinedAt ? new Date(a.joinedAt).getTime() : 0;
        const timeB = b.joinedAt ? new Date(b.joinedAt).getTime() : 0;
        return timeB - timeA;
      });
    }

    return sorted;
  }, [
    enrichedParticipants,
    debouncedLocationSearch,
    selectedInterest,
    minCompatibility,
    genderFilter,
    sortBy,
    eventCity,
  ]);

  const visibleParticipants = filteredAndSorted.slice(0, visibleCount);
  const hasMore = visibleCount < filteredAndSorted.length;

  return (
    <section className="section-block participant-discovery-section">
      <div className="participant-discovery-header">
        <div>
          <span className="eyebrow">GOING TOGETHER</span>
          <h2 className="display">People going to this event</h2>
          <p className="subtle">
            Discover confirmed attendees, shared vibes, and who&apos;s nearby.
          </p>
        </div>

        <div className="participant-discovery-controls">
          <label className="participant-sort-select">
            <ArrowDownWideNarrow size={15} />
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortOption);
                setVisibleCount(PAGE_SIZE);
              }}
              aria-label="Sort participants"
            >
              <option value="recent">Recently Joined</option>
              <option value="taste_match">Highest Taste Match</option>
              <option value="nearest">Nearest Location</option>
              <option value="shared_interests">Shared Interests</option>
            </select>
          </label>

          <button
            type="button"
            className={`button ${filtersOpen ? "button-dark" : "button-light"}`}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <Filter size={15} />
            Filters
          </button>
        </div>
      </div>

      {wantsTasteMatch && !isAuthenticated && (
        <div className="participant-discovery-banner">
          <Sparkles size={16} />
          <span>Sign in to see your personalized taste match ranking.</span>
          <Link
            href={`/login?redirect=${encodeURIComponent(`/events/${eventId}`)}`}
            className="text-link"
          >
            Log in
          </Link>
        </div>
      )}

      {wantsTasteMatch && isAuthenticated && recommendationsQuery.isFetching && (
        <div className="participant-discovery-banner">
          <Loader2 size={16} className="animate-spin" />
          <span>Calculating your personalized compatibility ranking…</span>
        </div>
      )}

      {wantsTasteMatch && isAuthenticated && recommendationsQuery.isError && (
        <div className="participant-discovery-banner">
          <Sparkles size={16} />
          <span>
            Complete your event preferences to unlock personalized taste scores.
          </span>
          <Link
            href={`/buddies/discover?${new URLSearchParams({
              eventId,
              eventTitle,
            }).toString()}`}
            className="text-link"
          >
            Set preferences
          </Link>
        </div>
      )}

      {filtersOpen && (
        <div className="participant-filters-panel">
          <label className="discover-filter-input-wrap">
            <Search size={15} />
            <input
              type="search"
              value={locationSearch}
              onChange={(e) => {
                setLocationSearch(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Search name or city..."
              aria-label="Search participants by name or location"
            />
          </label>

          {availableInterests.length > 0 && (
            <label className="discover-filter-input-wrap">
              <select
                value={selectedInterest}
                onChange={(e) => {
                  setSelectedInterest(e.target.value);
                  setVisibleCount(PAGE_SIZE);
                }}
                aria-label="Filter by common interest"
              >
                <option value="">All interests</option>
                {availableInterests.map((interest) => (
                  <option key={interest} value={interest}>
                    {interest}
                  </option>
                ))}
              </select>
            </label>
          )}

          {wantsTasteMatch && (
            <label className="discover-filter-input-wrap">
              <select
                value={String(minCompatibility)}
                onChange={(e) => {
                  setMinCompatibility(Number(e.target.value));
                  setVisibleCount(PAGE_SIZE);
                }}
                aria-label="Filter by compatibility range"
              >
                <option value="0">Any match %</option>
                <option value="70">70%+ match</option>
                <option value="85">85%+ match</option>
              </select>
            </label>
          )}

          {availableGenders.length > 0 && (
            <label className="discover-filter-input-wrap">
              <select
                value={genderFilter}
                onChange={(e) => {
                  setGenderFilter(e.target.value);
                  setVisibleCount(PAGE_SIZE);
                }}
                aria-label="Filter by gender"
              >
                <option value="">All genders</option>
                {availableGenders.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      {participantsQuery.isLoading && !rawParticipants.length ? (
        <LoadingRows count={3} />
      ) : participantsQuery.isError && !rawParticipants.length ? (
        <ErrorState retry={() => void participantsQuery.refetch()} />
      ) : visibleParticipants.length ? (
        <>
          <div className="participant-cards-grid">
            {visibleParticipants.map((p) => {
              const displayName =
                p.name?.trim() ||
                `${p.firstName ?? ""} ${p.lastName ?? ""}`.trim() ||
                p.userName ||
                "Member";
              const locationLabel = [p.city || p.location, p.displayDistance]
                .filter(Boolean)
                .join(" · ");

              const attendeeId = String(p.userId);
              const isSelf =
                Boolean(user?.id && String(user.id) === attendeeId) ||
                Boolean(user?.userName && user.userName === p.userName);
              const isAlreadyAmigo = connectionIds.has(attendeeId);
              const hasIncomingRequest = incomingRequestIds.has(attendeeId);
              const hasSentRequest = outgoingRequestIds.has(attendeeId);

              const handleSendBuddyRequest = () => {
                if (isSelf || isAlreadyAmigo || hasSentRequest || isAdminViewer) {
                  return;
                }
                createConnectionMutation.mutate(
                  {
                    data: {
                      personId: attendeeId,
                      eventId: String(eventId),
                      message: `Hey ${displayName}, we're both going to ${eventTitle}! Want to connect?`,
                    },
                  },
                  {
                    onSuccess: () => {
                      setSentBuddyIds((prev) =>
                        prev.includes(attendeeId) ? prev : [...prev, attendeeId],
                      );
                      toast.success(`Buddy request sent to ${displayName}.`);
                      void qc.invalidateQueries({
                        queryKey: getGetBuddiesQueryKey(),
                      });
                      void qc.invalidateQueries({
                        queryKey: getListNotificationsQueryKey(),
                      });
                    },
                    onError: (err) => {
                      toast.error(
                        err instanceof Error
                          ? err.message
                          : "Could not send buddy request.",
                      );
                    },
                  },
                );
              };

              const handleAcceptBuddyRequest = () => {
                respondConnectionMutation.mutate(
                  { personId: attendeeId, data: { action: "accept" } },
                  {
                    onSuccess: () => {
                      toast.success(`You and ${displayName} are now Amigos!`);
                      void qc.invalidateQueries({
                        queryKey: getGetBuddiesQueryKey(),
                      });
                      void qc.invalidateQueries({
                        queryKey: getListNotificationsQueryKey(),
                      });
                      void qc.invalidateQueries({
                        queryKey: getListConversationsQueryKey(),
                      });
                    },
                    onError: (err) => {
                      toast.error(
                        err instanceof Error
                          ? err.message
                          : "Could not accept request.",
                      );
                    },
                  },
                );
              };

              return (
                <article
                  key={attendeeId}
                  className="participant-social-card"
                >
                  <div className="participant-social-top">
                    <Link
                      href={`/profile/${encodeURIComponent(p.userName)}`}
                      className="flex min-w-0 flex-1 items-center gap-3"
                      style={{ textDecoration: "none", color: "inherit" }}
                    >
                      <Avatar
                        person={{
                          id: p.userId,
                          name: displayName,
                          firstName: p.firstName,
                          lastName: p.lastName,
                          userName: p.userName,
                          profileImageUrl: p.profileImageUrl ?? p.profileImage,
                        }}
                        size="md"
                      />
                      <div className="participant-social-identity">
                        <strong>{displayName}</strong>
                        <span>@{p.userName}</span>
                        {locationLabel && (
                          <small>
                            <MapPin size={12} /> {locationLabel}
                          </small>
                        )}
                      </div>
                    </Link>
                    {p.matchScore !== null && (
                      <span className="match-pill">
                        {p.matchScore}% match
                      </span>
                    )}
                  </div>

                  {p.bio && <p className="participant-social-bio">{p.bio}</p>}

                  <div className="participant-social-tags">
                    <span className="participation-badge going">
                      <Check size={12} />
                      {p.registrationStatus || "Confirmed"}
                    </span>
                    {p.sharedInterests.slice(0, 2).map((interest) => (
                      <span
                        className="tag tag-shared"
                        key={`shared-${interest}`}
                      >
                        <Sparkles size={11} /> {interest}
                      </span>
                    ))}
                    {(p.interests ?? [])
                      .filter(
                        (i) =>
                          !p.sharedInterests.some(
                            (s) => s.toLowerCase() === i.toLowerCase(),
                          ),
                      )
                      .slice(0, 2)
                      .map((interest) => (
                        <span className="tag" key={interest}>
                          {interest}
                        </span>
                      ))}
                  </div>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                      flexWrap: "wrap",
                      marginTop: 10,
                      paddingTop: 10,
                      borderTop: "1px solid #f0ebe3",
                    }}
                  >
                    <Link
                      href={`/profile/${encodeURIComponent(p.userName)}`}
                      className="text-link"
                      style={{ fontSize: 13 }}
                    >
                      View Profile
                    </Link>

                    {isSelf && (
                      <span className="participation-badge going">
                        <Check size={12} /> You
                      </span>
                    )}

                    {!isAdminViewer && !isSelf && (
                      !isAuthenticated ? (
                        <Link
                          href={`/login?redirect=${encodeURIComponent(`/events/${eventId}`)}`}
                          className="button button-light"
                          style={{ fontSize: 12, padding: "6px 12px" }}
                        >
                          <UserPlus size={14} /> Sign in to connect
                        </Link>
                      ) : isAlreadyAmigo ? (
                        <span className="participation-badge accepted">
                          <UserCheck size={13} /> Already Amigos
                        </span>
                      ) : hasIncomingRequest ? (
                        <button
                          type="button"
                          className="button button-dark"
                          style={{ fontSize: 12, padding: "6px 12px" }}
                          disabled={respondConnectionMutation.isPending}
                          onClick={handleAcceptBuddyRequest}
                        >
                          <Check size={14} /> Accept Request
                        </button>
                      ) : hasSentRequest ? (
                        <span className="participation-badge pending">
                          <Clock3 size={13} /> Request Sent
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="button button-dark"
                          style={{ fontSize: 12, padding: "6px 12px" }}
                          disabled={createConnectionMutation.isPending}
                          onClick={handleSendBuddyRequest}
                        >
                          <UserPlus size={14} /> Send Buddy Request
                        </button>
                      )
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {hasMore && (
            <div style={{ display: "flex", justifyContent: "center", marginTop: 22 }}>
              <button
                type="button"
                className="button button-light"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              >
                <Users size={15} />
                Show more participants ({filteredAndSorted.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </>
      ) : (
        <EmptyState
          title="No confirmed participants match yet"
          text="Confirmed attendees will appear here as soon as people join this event."
        />
      )}
    </section>
  );
}
