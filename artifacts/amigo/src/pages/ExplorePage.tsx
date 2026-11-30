import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  ArrowRight,
  Compass,
  Flame,
  Sparkles,
  Users,
} from "lucide-react";
import {
  getGetBuddiesQueryKey,
  useCreateConnection,
  useGetBuddies,
  useListClans,
  useListPeople,
} from "@workspace/api-client-react";

import {
  eventApi,
  isApprovedPublicEvent,
  parseEventDate,
  type EventResponse,
  type InterestCategory,
} from "../api/eventApi";
import { tasteProfileApi } from "../api/tasteProfileApi";
import { useAuth } from "../auth/AuthProvider";
import { PublicEventCard } from "../components/PublicEventCard";
import {
  Button,
  ClanCard,
  EmptyState,
  ErrorState,
  LoadingRows,
  PageTitle,
  PersonCard,
  SectionHeading,
} from "../components/amigo-ui";

type ExploreCategory = {
  id: string;
  label: string;
  apiCategories: InterestCategory[];
  keywords: string[];
};

const EXPLORE_CATEGORIES: ExploreCategory[] = [
  { id: "all", label: "All", apiCategories: [], keywords: [] },
  {
    id: "music",
    label: "Music & Concerts",
    apiCategories: ["MUSIC"],
    keywords: ["music", "concert", "live", "band", "dj", "gig"],
  },
  {
    id: "travel",
    label: "Travel & Adventure",
    apiCategories: ["SPORTS"],
    keywords: ["travel", "trip", "hike", "trek", "camp", "adventure", "outdoors"],
  },
  {
    id: "food",
    label: "Food & Cafes",
    apiCategories: ["FOOD"],
    keywords: ["food", "cafe", "coffee", "dinner", "brunch", "tasting", "culinary"],
  },
  {
    id: "sports",
    label: "Sports & Fitness",
    apiCategories: ["SPORTS"],
    keywords: ["sport", "run", "fitness", "yoga", "gym", "cycling", "football"],
  },
  {
    id: "movies",
    label: "Movies & Entertainment",
    apiCategories: ["MOVIES", "COMEDY"],
    keywords: ["movie", "film", "cinema", "comedy", "standup", "show"],
  },
  {
    id: "arts",
    label: "Arts & Photography",
    apiCategories: ["ARTS_AND_CRAFTS", "PHOTOGRAPHY", "THEATRE"],
    keywords: ["art", "craft", "photo", "gallery", "theatre", "painting"],
  },
  {
    id: "tech",
    label: "Technology & Gaming",
    apiCategories: ["TECHNOLOGY"],
    keywords: ["tech", "ai", "coding", "hackathon", "gaming", "esports", "startup"],
  },
  {
    id: "campus",
    label: "College & Campus",
    apiCategories: ["THEATRE", "TECHNOLOGY", "SPORTS"],
    keywords: ["college", "campus", "university", "student", "fest", "club"],
  },
  {
    id: "networking",
    label: "Networking & Meetups",
    apiCategories: ["TECHNOLOGY", "FOOD", "COMEDY"],
    keywords: ["network", "meetup", "mixer", "social", "founders", "community"],
  },
];

function matchesExploreCategory(
  event: EventResponse,
  selected: ExploreCategory,
): boolean {
  if (selected.id === "all") return true;
  if (selected.apiCategories.includes(event.category)) return true;
  const text = [
    event.title,
    event.description,
    ...(event.tags ?? []),
  ]
    .join(" ")
    .toLowerCase();
  return selected.keywords.some((kw) => text.includes(kw));
}

function scoreEventByTaste(
  event: EventResponse,
  tasteDimensions: Record<string, number>,
): number {
  const popularity = event.participantCount ?? event.attendeeCount ?? 0;
  const categoryKey = String(event.category ?? "").toLowerCase();
  const tags = (event.tags ?? []).map((t) => t.toLowerCase());

  let affinity = 0;
  for (const [dim, weight] of Object.entries(tasteDimensions)) {
    const dimLower = dim.toLowerCase();
    if (
      categoryKey.includes(dimLower) ||
      dimLower.includes(categoryKey) ||
      tags.some((t) => t.includes(dimLower) || dimLower.includes(t))
    ) {
      affinity += weight * 10;
    }
  }
  return affinity + Math.min(popularity, 25) * 0.25;
}

export default function ExplorePage() {
  const { user, isAuthenticated } = useAuth();
  const qc = useQueryClient();
  const isAdminViewer = user?.role === "ADMIN";
  const [selectedCategoryId, setSelectedCategoryId] = useState("all");
  const [sentIds, setSentIds] = useState<string[]>([]);

  const selectedCategory =
    EXPLORE_CATEGORIES.find((c) => c.id === selectedCategoryId) ??
    EXPLORE_CATEGORIES[0];

  const eventsQuery = useQuery({
    queryKey: ["events", "explore-curated"],
    queryFn: () => eventApi.getEvents(),
  });

  const tasteQuery = useQuery({
    queryKey: ["explore-taste-profile", user?.id],
    enabled: isAuthenticated && !isAdminViewer,
    retry: false,
    queryFn: () => tasteProfileApi.getProfile(),
  });

  const peopleQuery = useListPeople();
  const buddiesQuery = useGetBuddies({
    query: {
      queryKey: getGetBuddiesQueryKey(),
      enabled: isAuthenticated && !isAdminViewer,
    },
  });
  const clansQuery = useListClans({});
  const createConnection = useCreateConnection();

  const approvedEvents = useMemo(
    () =>
      (eventsQuery.data ?? []).filter(
        (e) => isApprovedPublicEvent(e) && matchesExploreCategory(e, selectedCategory),
      ),
    [eventsQuery.data, selectedCategory],
  );

  // De-duplicated event sections: Recommended for You & Upcoming Experiences
  const { recommendedEvents, upcomingEvents } = useMemo(() => {
    const tasteDimensions = tasteQuery.data?.dimensions ?? {};
    const ranked = [...approvedEvents].sort(
      (a, b) =>
        scoreEventByTaste(b, tasteDimensions) -
        scoreEventByTaste(a, tasteDimensions),
    );

    const recommended = ranked.slice(0, 6);
    const seenIds = new Set(recommended.map((e) => String(e.id)));

    const now = Date.now();
    const remainingUpcoming = approvedEvents
      .filter((e) => !seenIds.has(String(e.id)))
      .sort((a, b) => {
        const aTime = parseEventDate(a.startTime)?.getTime() ?? Number.MAX_SAFE_INTEGER;
        const bTime = parseEventDate(b.startTime)?.getTime() ?? Number.MAX_SAFE_INTEGER;
        const aFuture = aTime >= now - 60 * 60 * 1000 ? 0 : 1;
        const bFuture = bTime >= now - 60 * 60 * 1000 ? 0 : 1;
        if (aFuture !== bFuture) return aFuture - bFuture;
        return aTime - bTime;
      })
      .slice(0, 6);

    return {
      recommendedEvents: recommended,
      upcomingEvents: remainingUpcoming,
    };
  }, [approvedEvents, tasteQuery.data?.dimensions]);

  const peopleNearby = useMemo(() => {
    const fromBuddies = buddiesQuery.data?.suggestions ?? [];
    const fromPeople = peopleQuery.data ?? [];
    const combined = fromBuddies.length ? fromBuddies : fromPeople;
    return combined.filter((p) => !user?.id || String(p.id) !== String(user.id)).slice(0, 8);
  }, [buddiesQuery.data?.suggestions, peopleQuery.data, user?.id]);

  const popularCommunities = useMemo(() => {
    const all = clansQuery.data ?? [];
    if (selectedCategory.id === "all") return all.slice(0, 8);
    const filtered = all.filter((clan) => {
      const text = `${clan.name} ${clan.category} ${clan.description ?? ""}`.toLowerCase();
      return (
        selectedCategory.apiCategories.some((c) =>
          c.toLowerCase().includes(clan.category.toLowerCase()),
        ) || selectedCategory.keywords.some((kw) => text.includes(kw))
      );
    });
    return (filtered.length ? filtered : all).slice(0, 8);
  }, [clansQuery.data, selectedCategory]);

  const trendingInterests = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of eventsQuery.data ?? []) {
      if (!isApprovedPublicEvent(ev)) continue;
      for (const tag of ev.tags ?? []) {
        const clean = tag.trim();
        if (clean) counts.set(clean, (counts.get(clean) ?? 0) + 1);
      }
      if (ev.category) {
        const cat = ev.category.replaceAll("_", " ");
        counts.set(cat, (counts.get(cat) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, count]) => ({ name, count }));
  }, [eventsQuery.data]);

  const handleConnect = (personId: string) => {
    createConnection.mutate(
      {
        data: {
          personId,
          message: "Hey! Saw you on BuddySync Explore — want to connect?",
        },
      },
      {
        onSuccess: () => {
          setSentIds((prev) => (prev.includes(personId) ? prev : [...prev, personId]));
          void qc.invalidateQueries({ queryKey: getGetBuddiesQueryKey() });
        },
      },
    );
  };

  return (
    <main className="page-shell content-page">
      {/* Social Discovery Category Pills + Action in one line */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 16,
          marginBottom: 20,
        }}
      >
        <div
          className="filter-row"
          role="tablist"
          aria-label="Explore categories"
          style={{ flex: 1, minWidth: 0, margin: 0 }}
        >
          {EXPLORE_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={selectedCategoryId === cat.id}
              className={`filter-chip ${selectedCategoryId === cat.id ? "selected" : ""}`}
              onClick={() => setSelectedCategoryId(cat.id)}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <Link href="/events" className="button button-dark" style={{ flexShrink: 0 }}>
          Browse all events
          <ArrowRight size={16} />
        </Link>
      </div>

      <div className="mt-8 space-y-12">
        {/* 1. Recommended for You */}
        <section>
          <SectionHeading
            title={
              tasteQuery.data?.initialized
                ? "Recommended for You"
                : "Featured Experiences"
            }
            href="/events"
            link="See all events"
          />

          {eventsQuery.isLoading ? (
            <LoadingRows count={2} />
          ) : eventsQuery.isError ? (
            <ErrorState retry={() => void eventsQuery.refetch()} />
          ) : recommendedEvents.length ? (
            <div className="flex gap-5 overflow-x-auto pb-3 snap-x snap-mandatory">
              {recommendedEvents.map((event) => (
                <div
                  key={`rec-${event.id}`}
                  className="min-w-[290px] max-w-[340px] flex-shrink-0 snap-start"
                >
                  <PublicEventCard event={event} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No matching experiences yet"
              text="Try selecting All categories or browse the full Events catalogue."
              href="/events"
              cta="Open Events"
            />
          )}
        </section>

        {/* 2. People Nearby */}
        {!isAdminViewer && (
          <section>
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users size={18} />
                <h2 style={{ margin: 0, fontSize: 22 }}>People Nearby</h2>
              </div>
              <Link
                href={isAuthenticated ? "/my-amigos" : "/login?redirect=%2Fexplore"}
                className="text-link"
              >
                {isAuthenticated ? "My Amigos" : "Sign in to connect"}
              </Link>
            </div>

            {peopleQuery.isLoading || buddiesQuery.isLoading ? (
              <LoadingRows count={2} />
            ) : peopleNearby.length ? (
              <div className="flex gap-4 overflow-x-auto pb-3 snap-x snap-mandatory">
                {peopleNearby.map((person) => {
                  const alreadySent = sentIds.includes(person.id);
                  return (
                    <div
                      key={person.id}
                      className="min-w-[280px] max-w-[320px] flex-shrink-0 snap-start"
                    >
                      <PersonCard
                        person={person}
                        action={
                          isAuthenticated ? (
                            <Button
                              variant="light"
                              disabled={createConnection.isPending || alreadySent}
                              onClick={() => handleConnect(person.id)}
                            >
                              {alreadySent ? "Request sent" : "Connect"}
                            </Button>
                          ) : (
                            <Link
                              href={`/login?redirect=${encodeURIComponent("/explore")}`}
                              className="button button-light"
                            >
                              Sign in
                            </Link>
                          )
                        }
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                title="Discover people on BuddySync"
                text={
                  isAuthenticated
                    ? "Check back soon as more members join near you."
                    : "Sign in to see people nearby who share your interests."
                }
                href={isAuthenticated ? "/buddies/discover" : "/login?redirect=%2Fexplore"}
                cta={isAuthenticated ? "Find buddies" : "Sign in"}
              />
            )}
          </section>
        )}

        {/* 3. Popular Communities */}
        <section>
          <SectionHeading
            title="Popular Communities"
            href="/clans"
            link="All communities"
          />

          {clansQuery.isLoading ? (
            <LoadingRows count={2} />
          ) : clansQuery.isError ? (
            <ErrorState retry={() => void clansQuery.refetch()} />
          ) : popularCommunities.length ? (
            <div className="flex gap-5 overflow-x-auto pb-3 snap-x snap-mandatory">
              {popularCommunities.map((clan) => (
                <div
                  key={clan.id}
                  className="min-w-[280px] max-w-[320px] flex-shrink-0 snap-start"
                >
                  <ClanCard clan={clan} />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No communities yet"
              text="Start a community around the things you love."
              href="/clans"
              cta="Browse communities"
            />
          )}
        </section>

        {/* 4. Trending Interests */}
        {trendingInterests.length > 0 && (
          <section>
            <div className="mb-3 flex items-center gap-2">
              <Flame size={18} />
              <h2 style={{ margin: 0, fontSize: 22 }}>Trending Interests</h2>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {trendingInterests.map((item) => (
                <Link
                  key={item.name}
                  href={`/events?search=${encodeURIComponent(item.name)}`}
                  className="filter-chip inline-flex items-center gap-2"
                  style={{ textDecoration: "none" }}
                >
                  <Sparkles size={13} />
                  <span>{item.name}</span>
                  <span className="subtle" style={{ fontSize: 12 }}>
                    ({item.count})
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* 5. Upcoming Experiences (de-duplicated from Recommended for You) */}
        <section>
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Compass size={18} />
              <h2 style={{ margin: 0, fontSize: 22 }}>Upcoming Experiences</h2>
            </div>
            <Link href="/events" className="text-link">
              Full event catalogue <ArrowRight size={14} />
            </Link>
          </div>

          {eventsQuery.isLoading ? (
            <LoadingRows count={2} />
          ) : upcomingEvents.length ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {upcomingEvents.map((event) => (
                <PublicEventCard key={`upcoming-${event.id}`} event={event} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="All caught up"
              text="Explore the full Events catalogue to filter by date, city, and price."
              href="/events"
              cta="Go to Events"
            />
          )}
        </section>
      </div>
    </main>
  );
}
