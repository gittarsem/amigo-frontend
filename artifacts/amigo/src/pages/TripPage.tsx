import { useCallback, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { AlertTriangle, CalendarDays, Info, Leaf, Loader2, MapPin, Undo2, Users, Wallet } from "lucide-react";
import { EmptyState, ErrorState, LoadingRows, SectionHeading } from "../components/amigo-ui";
import { TripChat } from "../components/trip/TripChat";
import { TripItemCard, type ItemCardActions } from "../components/trip/TripItemCard";
import {
  DecisionCard,
  OpenPollForm,
  TripCostBreakdown,
  TripCostSummary,
  TripMembers,
  TripMiniMap,
  TripReminders,
  formatBudgetBand,
} from "../components/trip/TripPanels";
import { useAuth } from "../auth/AuthProvider";
import { tripErrorMessage, tripErrorStatus, type TripItem } from "../api/tripApi";
import {
  useMyConnections,
  useTrip,
  useTripActions,
  useTripDecisionHistory,
  useTripLive,
  useTripMessages,
  useTripReminders,
} from "../hooks/use-trips";
import { dayHeading, formatTripDate, formatTripDateTime } from "../lib/tripFormat";

const MAX_TRIP_MEMBERS = 10;

export default function TripPage() {
  const { tripId = "" } = useParams<{ tripId: string }>();
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const viewerId = user ? String(user.id) : null;

  const tripQuery = useTrip(tripId);
  const trip = tripQuery.data;
  const live = useTripLive(tripId, trip);
  const messagesQuery = useTripMessages(tripId, live.working);
  const remindersQuery = useTripReminders(tripId, trip?.version);
  const connectionsQuery = useMyConnections(Boolean(trip));
  const actions = useTripActions(tripId);
  const [showPastPolls, setShowPastPolls] = useState(false);
  const historyQuery = useTripDecisionHistory(tripId, showPastPolls);

  const memberName = useCallback(
    (userId: number | null | undefined) => {
      if (userId === null || userId === undefined) return null;
      if (viewerId && String(userId) === viewerId) return "You";
      const member = trip?.members.find((candidate) => candidate.user_id === userId);
      if (member?.first_name) return member.first_name;
      return connectionsQuery.data?.find((connection) => connection.userId === userId)?.name ?? null;
    },
    [trip?.members, connectionsQuery.data, viewerId],
  );

  const days = useMemo(() => {
    const groups = new Map<number, TripItem[]>();
    for (const item of trip?.items ?? []) {
      const list = groups.get(item.day) ?? [];
      list.push(item);
      groups.set(item.day, list);
    }
    return [...groups.entries()].sort(([a], [b]) => a - b);
  }, [trip?.items]);

  if (tripQuery.isLoading) {
    return (
      <main className="page-shell content-page">
        <LoadingRows />
      </main>
    );
  }

  if (tripQuery.isError || !trip) {
    const status = tripErrorStatus(tripQuery.error);
    return (
      <main className="page-shell content-page narrow-page">
        <Link className="back-link" href="/trips">
          ← My trips
        </Link>
        {status === 403 ? (
          <EmptyState
            title="You're not on this trip"
            text={tripErrorMessage(tripQuery.error, "Ask someone on the trip to add you.")}
            href="/trips"
            cta="My trips"
          />
        ) : status === 404 ? (
          <EmptyState title="Trip not found" text="It may have been deleted." href="/trips" cta="My trips" />
        ) : (
          <>
            <ErrorState retry={() => void tripQuery.refetch()} />
            <p className="subtle trip-error-detail">{tripErrorMessage(tripQuery.error)}</p>
          </>
        )}
      </main>
    );
  }

  const group = trip.members.length > 1;
  const busy =
    actions.move.isPending ||
    actions.remove.isPending ||
    actions.undo.isPending ||
    actions.addMember.isPending ||
    actions.updateOrigin.isPending ||
    actions.removeMember.isPending ||
    actions.leave.isPending;
  // While the planner edits, card actions would only get a 409.
  const editingBlocked = live.working || busy;
  const openDecisions = (trip.decisions ?? []).filter((decision) => decision.status === "open");
  const pastDecisions = (historyQuery.data?.decisions ?? []).filter((decision) => decision.status !== "open");
  const prefs = trip.preferences;
  const drafting = trip.version === 0;

  const cardActions: ItemCardActions = {
    disabled: editingBlocked,
    onVote: (item, value) => actions.voteItem.mutate({ itemId: item.item_id, value }),
    onRemove: (item) => {
      if (window.confirm(`Remove “${item.title}” from the plan?`)) {
        actions.remove.mutate({ itemId: item.item_id, ifVersion: trip.version });
      }
    },
    onMove: (item, change) => actions.move.mutate({ itemId: item.item_id, ifVersion: trip.version, ...change }),
  };

  return (
    <main className="page-shell content-page trip-page">
      <Link className="back-link" href="/trips">
        ← My trips
      </Link>

      <header className="trip-hero fade-up">
        <div className="trip-hero-copy">
          <span className="eyebrow">
            Trip plan · {trip.event.city}
            {formatTripDate(trip.timeline.show_day) ? ` · ${formatTripDate(trip.timeline.show_day)}` : ""}
          </span>
          <h1 className="display">{trip.event.title}</h1>
          <p className="subtle">
            <MapPin size={15} /> {trip.event.venue_name} · show at {formatTripDateTime(trip.timeline.show_start)}
          </p>
          <div className="trip-facts">
            <span>
              <CalendarDays size={13} /> {trip.timeline.days} day{trip.timeline.days === 1 ? "" : "s"}
            </span>
            <span>
              <Users size={13} /> {group ? `${trip.members.length} people` : "Solo"}
            </span>
            <span>
              <Wallet size={13} /> {formatBudgetBand(prefs.budget_band)}
            </span>
            {prefs.veg_only && (
              <span>
                <Leaf size={13} /> Veg only
              </span>
            )}
            {prefs.interests?.slice(0, 4).map((interest) => (
              <span key={interest}>{interest}</span>
            ))}
          </div>
        </div>

        <div className="trip-hero-side">
          <TripCostSummary trip={trip} />
          <div className="trip-hero-actions">
            <span className={`trip-status${live.working ? " working" : ""}`} role="status">
              {live.working ? (
                <>
                  <Loader2 size={13} className="animate-spin" /> Planner is working…
                </>
              ) : (
                <>Version {trip.version}</>
              )}
            </span>
            <button
              type="button"
              className="button button-light"
              disabled={editingBlocked || trip.version <= 1}
              onClick={() => actions.undo.mutate(trip.version)}
              title="Undo the last change"
            >
              {actions.undo.isPending ? <Loader2 size={14} className="animate-spin" /> : <Undo2 size={14} />} Undo
            </button>
          </div>
        </div>
      </header>

      {live.liveNotice && (
        <div className="trip-notice" role="status">
          <Info size={15} /> {live.liveNotice}
        </div>
      )}

      {trip.warnings?.length > 0 && (
        <ul className="trip-warnings" aria-label="Things to check">
          {trip.warnings.map((warning) => (
            <li key={warning}>
              <AlertTriangle size={14} aria-hidden="true" /> {warning}
            </li>
          ))}
        </ul>
      )}

      {openDecisions.length > 0 && (
        <section className="trip-open-polls" aria-label="Open group polls">
          {openDecisions.map((decision) => (
            <DecisionCard
              key={decision.decision_id}
              decision={decision}
              trip={trip}
              viewerId={viewerId}
              memberName={memberName}
              busy={actions.voteDecision.isPending}
              onVote={(decisionId, option) => actions.voteDecision.mutate({ decisionId, option })}
            />
          ))}
        </section>
      )}

      <div className="trip-layout">
        <div className="trip-main">
          <section aria-label="Itinerary">
            {drafting && (
              <div className="trip-drafting">
                <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                <div>
                  <strong>Drafting your trip</strong>
                  <span>
                    The planner is picking a hotel, food before and after the show, and the way back. This takes
                    about a minute. You can watch it in the chat.
                  </span>
                </div>
              </div>
            )}

            {trip.booking_disclosure && (
              <p className="trip-disclosure">
                <Info size={13} aria-hidden="true" /> {trip.booking_disclosure}
              </p>
            )}

            {days.length === 0 ? (
              <div className="empty-state">
                <h3>Nothing planned yet</h3>
                <p>Ask the planner in the chat to start, for example “plan this trip for me”.</p>
              </div>
            ) : (
              days.map(([day, items]) => {
                const heading = dayHeading(day, trip.timeline.show_day);
                return (
                  <section key={day} className="trip-day">
                    <h2 className="trip-day-title display">
                      {heading.title}
                      {heading.date && <span>{heading.date}</span>}
                    </h2>
                    <div className="trip-day-items">
                      {items.map((item) => (
                        <TripItemCard
                          key={item.item_id}
                          item={item}
                          trip={trip}
                          viewerId={viewerId}
                          memberName={memberName}
                          actions={cardActions}
                        />
                      ))}
                    </div>
                  </section>
                );
              })
            )}
          </section>

          {trip.costs?.lines?.length > 0 && (
            <section className="section-block">
              <SectionHeading title="What it costs" />
              <TripCostBreakdown trip={trip} memberName={memberName} />
            </section>
          )}

          <section className="section-block">
            <SectionHeading title="Reminders" />
            <TripReminders
              reminders={remindersQuery.data?.reminders ?? []}
              viewerId={viewerId}
              loading={remindersQuery.isLoading && trip.version > 0}
            />
          </section>

          <section className="section-block">
            <SectionHeading title="Where everything is" />
            <TripMiniMap trip={trip} />
          </section>

          <section className="section-block">
            <SectionHeading title={group ? "Travelling together" : "Travelling with"} />
            <TripMembers
              trip={trip}
              viewerId={viewerId}
              connections={connectionsQuery.data ?? []}
              maxMembers={MAX_TRIP_MEMBERS}
              disabled={live.working}
              busy={busy}
              onAdd={(userId, originCity) => actions.addMember.mutate({ userId, originCity })}
              onRemove={(userId, name) => {
                if (window.confirm(`Remove ${name} from this trip? Their journey is taken out of the plan.`)) {
                  actions.removeMember.mutate(userId);
                }
              }}
              onLeave={() => {
                if (
                  window.confirm(
                    group
                      ? "Leave this trip? The others keep planning without you."
                      : "Leave this trip? You won't be able to open it again.",
                  )
                ) {
                  actions.leave.mutate(undefined, { onSuccess: () => navigate("/trips") });
                }
              }}
              onChangeOrigin={(city) => actions.updateOrigin.mutate(city)}
            />
          </section>

          {group && (
            <section className="section-block">
              <SectionHeading title="Decide together" />
              <div className="trip-panel">
                <p className="trip-mini-text">
                  Start a poll when the group should agree on something. Everyone on the trip gets a vote.
                </p>
                <OpenPollForm
                  trip={trip}
                  busy={actions.openDecision.isPending || live.working}
                  onOpen={(body) => actions.openDecision.mutate(body)}
                />
                <button
                  type="button"
                  className="trip-text-button"
                  onClick={() => setShowPastPolls((open) => !open)}
                  aria-expanded={showPastPolls}
                >
                  {showPastPolls ? "Hide past polls" : "Show past polls"}
                </button>
                {showPastPolls &&
                  (historyQuery.isLoading ? (
                    <p className="trip-mini-text">Loading…</p>
                  ) : pastDecisions.length === 0 ? (
                    <p className="trip-mini-text">No past polls yet.</p>
                  ) : (
                    pastDecisions.map((decision) => (
                      <DecisionCard
                        key={decision.decision_id}
                        decision={decision}
                        trip={trip}
                        viewerId={viewerId}
                        memberName={memberName}
                        busy
                        onVote={() => undefined}
                      />
                    ))
                  ))}
              </div>
            </section>
          )}
        </div>

        <aside className="trip-aside">
          <TripChat
            tripId={tripId}
            messages={messagesQuery.data ?? []}
            loading={messagesQuery.isLoading}
            viewerId={viewerId}
            memberName={memberName}
            working={live.working}
            progress={live.progress}
            jobError={live.jobError}
            onClearJobError={live.clearJobError}
            onSent={live.follow}
          />
        </aside>
      </div>
    </main>
  );
}
