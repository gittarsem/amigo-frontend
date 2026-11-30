import { useMemo, useState, type FormEvent } from "react";
import {
  AlarmClock,
  Check,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  Pencil,
  Unlock,
  UserMinus,
  UserPlus,
  Vote,
  Wallet,
} from "lucide-react";
import type { BudgetBand, Decision, PlaceSlot, Reminder, Trip } from "../../api/tripApi";
import {
  BUDGET_LABELS,
  PLACE_SLOTS,
  SLOT_LABELS,
  formatDeadline,
  formatMoney,
  formatTripDateTime,
} from "../../lib/tripFormat";

type NameOf = (userId: number | null | undefined) => string | null;

// ---------------------------------------------------------------------------
// Costs
// ---------------------------------------------------------------------------

export function TripCostSummary({ trip }: { trip: Trip }) {
  const costs = trip.costs;
  if (!costs) return null;
  return (
    <div className="trip-cost-summary">
      <span className="eyebrow">
        <Wallet size={12} /> Per person
      </span>
      <strong className="display">{formatMoney(costs.per_person)}</strong>
      <span className="trip-mini-text">
        {costs.members} {costs.members === 1 ? "person" : "people"} · {costs.nights} night{costs.nights === 1 ? "" : "s"} ·{" "}
        {costs.rooms} room{costs.rooms === 1 ? "" : "s"}
      </span>
      {costs.not_included?.length > 0 && (
        <span className="trip-mini-text">Not included: {costs.not_included.join(", ")}</span>
      )}
    </div>
  );
}

export function TripCostBreakdown({ trip, memberName }: { trip: Trip; memberName: NameOf }) {
  const costs = trip.costs;
  if (!costs) return null;
  const perMember = Object.entries(costs.per_member ?? {});
  return (
    <div className="trip-panel">
      <table className="trip-cost-table">
        <tbody>
          {costs.lines.map((line) => (
            <tr key={`${line.item_id}-${line.title}`}>
              <td>
                <a href={`#trip-item-${line.item_id}`}>{line.title}</a>
                <span className={`trip-confidence ${line.confidence}`}>{line.confidence}</span>
              </td>
              <td>{formatMoney({ min: line.min, max: line.max, currency: "INR" })}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Per person</td>
            <td>{formatMoney(costs.per_person)}</td>
          </tr>
        </tfoot>
      </table>

      {perMember.length > 1 && (
        <div className="trip-per-member">
          <span className="eyebrow">Each person&apos;s total</span>
          {perMember.map(([userId, money]) => (
            <div key={userId}>
              <span>{memberName(Number(userId)) ?? "Member"}</span>
              <strong>{formatMoney(money)}</strong>
            </div>
          ))}
        </div>
      )}

      {costs.not_included?.length > 0 && (
        <p className="trip-mini-text">Not included: {costs.not_included.join(", ")}.</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Members
// ---------------------------------------------------------------------------

export interface ConnectionOption {
  userId: number;
  name: string;
  city: string | null;
}

interface TripMembersProps {
  trip: Trip;
  viewerId: string | null;
  connections: ConnectionOption[];
  maxMembers: number;
  disabled: boolean;
  busy: boolean;
  onAdd: (userId: number, originCity?: string) => void;
  onRemove: (userId: number, name: string) => void;
  onLeave: () => void;
  onChangeOrigin: (city: string) => void;
}

export function TripMembers({
  trip,
  viewerId,
  connections,
  maxMembers,
  disabled,
  busy,
  onAdd,
  onRemove,
  onLeave,
  onChangeOrigin,
}: TripMembersProps) {
  const [editingCity, setEditingCity] = useState(false);
  const [city, setCity] = useState("");
  const [adding, setAdding] = useState(false);
  const memberIds = useMemo(() => new Set(trip.members.map((member) => String(member.user_id))), [trip.members]);
  const candidates = connections.filter((connection) => !memberIds.has(String(connection.userId)));
  const full = trip.members.length >= maxMembers;
  const me = trip.members.find((member) => String(member.user_id) === viewerId);

  const submitCity = (event: FormEvent) => {
    event.preventDefault();
    const value = city.trim();
    if (value.length < 2) return;
    onChangeOrigin(value);
    setEditingCity(false);
  };

  return (
    <div className="trip-panel">
      <ul className="trip-member-list">
        {trip.members.map((member) => {
          const isMe = String(member.user_id) === viewerId;
          return (
            <li key={member.user_id}>
              <span className="avatar avatar-sm avatar-fallback" aria-hidden="true">
                {(member.first_name || "A").slice(0, 1).toUpperCase()}
              </span>
              <div>
                <strong>
                  {isMe ? "You" : member.first_name || "Member"}
                  {member.role === "creator" && <span className="trip-mini-badge">Started the trip</span>}
                </strong>
                <span>
                  <MapPin size={11} /> From {member.origin_city || "—"}
                </span>
              </div>
              {!isMe && trip.members.length > 1 && (
                <button
                  type="button"
                  className="trip-text-button danger"
                  disabled={disabled || busy}
                  onClick={() => onRemove(member.user_id, member.first_name || "this member")}
                  aria-label={`Remove ${member.first_name || "member"} from the trip`}
                >
                  <UserMinus size={13} />
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {me && (
        <div className="trip-member-me">
          {editingCity ? (
            <form className="trip-inline-form" onSubmit={submitCity}>
              <input
                value={city}
                onChange={(event) => setCity(event.target.value)}
                placeholder="e.g. Navi Mumbai"
                maxLength={80}
                aria-label="Your starting city"
                autoFocus
              />
              <button type="submit" className="button button-dark" disabled={disabled || busy || city.trim().length < 2}>
                Save
              </button>
              <button type="button" className="button button-light" onClick={() => setEditingCity(false)}>
                Cancel
              </button>
            </form>
          ) : (
            <button
              type="button"
              className="trip-text-button"
              disabled={disabled || busy}
              onClick={() => {
                setCity(me.origin_city ?? "");
                setEditingCity(true);
              }}
            >
              <Pencil size={13} /> Change my starting city
            </button>
          )}
        </div>
      )}

      {adding ? (
        <div className="trip-add-member">
          {candidates.length === 0 ? (
            <p className="trip-mini-text">Everyone you&apos;re connected with is already on this trip.</p>
          ) : (
            candidates.map((candidate) => (
              <button
                key={candidate.userId}
                type="button"
                className="trip-candidate"
                disabled={disabled || busy || full}
                onClick={() => {
                  onAdd(candidate.userId, candidate.city ?? undefined);
                  setAdding(false);
                }}
              >
                <span className="avatar avatar-sm avatar-fallback" aria-hidden="true">
                  {candidate.name.slice(0, 1).toUpperCase()}
                </span>
                <span>
                  <strong>{candidate.name}</strong>
                  {candidate.city && <small>{candidate.city}</small>}
                </span>
                <UserPlus size={14} />
              </button>
            ))
          )}
          <button type="button" className="trip-text-button" onClick={() => setAdding(false)}>
            Close
          </button>
        </div>
      ) : (
        <div className="trip-member-actions">
          <button
            type="button"
            className="button button-light"
            disabled={disabled || busy || full}
            onClick={() => setAdding(true)}
            title={full ? `A trip holds up to ${maxMembers} people` : undefined}
          >
            <UserPlus size={15} /> Add an amigo
          </button>
          <button type="button" className="trip-text-button danger" disabled={busy} onClick={onLeave}>
            <LogOut size={13} /> Leave trip
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Group polls
// ---------------------------------------------------------------------------

const STATUS_LABELS: Record<string, string> = {
  open: "Open",
  passed: "Passed",
  applied: "Applied",
  failed: "Couldn't apply",
  rejected: "Rejected",
  tied: "Tied: plan kept",
  expired: "No votes: plan kept",
};

function optionLabel(decision: Decision, option: string): string {
  if (decision.kind === "variant" && option in BUDGET_LABELS) {
    return BUDGET_LABELS[option as BudgetBand];
  }
  if (option === "yes") return "Yes";
  if (option === "no") return "No";
  return option;
}

export function DecisionCard({
  decision,
  trip,
  viewerId,
  memberName,
  busy,
  onVote,
}: {
  decision: Decision;
  trip: Trip;
  viewerId: string | null;
  memberName: NameOf;
  busy: boolean;
  onVote: (decisionId: string, option: string) => void;
}) {
  const myVote = viewerId ? decision.votes?.[viewerId] : undefined;
  const open = decision.status === "open";
  const totalVotes = Object.values(decision.tally ?? {}).reduce((sum, value) => sum + value, 0);
  const opener = decision.opened_by === null ? "The planner" : memberName(decision.opened_by) ?? "A member";

  return (
    <div className={`trip-decision${open ? "" : " closed"}`}>
      <div className="trip-decision-head">
        <span className="trip-decision-icon" aria-hidden="true">
          <Vote size={15} />
        </span>
        <div>
          <strong>{decision.question}</strong>
          <span className="trip-mini-text">
            {opener} asked · {open ? formatDeadline(decision.deadline) : STATUS_LABELS[decision.status] ?? decision.status}
          </span>
        </div>
      </div>

      <div className="trip-decision-options">
        {decision.options.map((option) => {
          const votes = decision.tally?.[option] ?? 0;
          const share = totalVotes > 0 ? Math.round((votes / totalVotes) * 100) : 0;
          const chosen = myVote === option;
          const variant =
            decision.kind === "variant" ? trip.variants?.[option as BudgetBand] : undefined;
          return (
            <button
              key={option}
              type="button"
              className={`trip-decision-option${chosen ? " chosen" : ""}`}
              disabled={!open || busy}
              onClick={() => onVote(decision.decision_id, option)}
              aria-pressed={chosen}
            >
              <span className="trip-decision-bar" style={{ width: `${share}%` }} aria-hidden="true" />
              <span className="trip-decision-label">
                {chosen && <Check size={13} />} {optionLabel(decision, option)}
                {variant && (
                  <small>
                    {variant.stay} · {formatMoney(variant.cost_per_person)} pp
                  </small>
                )}
              </span>
              <span className="trip-decision-count">{votes}</span>
            </button>
          );
        })}
      </div>
      {open && (
        <p className="trip-mini-text">
          A clear majority decides straight away. Otherwise the top answer wins when the poll closes.
        </p>
      )}
    </div>
  );
}

/** Opens a group poll: lock or unlock a slot, pick a budget variant, or change the budget. */
export function OpenPollForm({
  trip,
  busy,
  onOpen,
}: {
  trip: Trip;
  busy: boolean;
  onOpen: (
    body:
      | { kind: "variant" }
      | { kind: "lock" | "unlock"; slot: PlaceSlot }
      | { kind: "pref"; changes: { budgetBand: BudgetBand } },
  ) => void;
}) {
  const [kind, setKind] = useState<"lock" | "budget" | "variant">("lock");
  const [slot, setSlot] = useState<PlaceSlot>("stay");
  const [band, setBand] = useState<BudgetBand>(trip.preferences.budget_band === "budget" ? "balanced" : "budget");
  const hasVariants = Object.keys(trip.variants ?? {}).length > 1;
  const slotLocked = Boolean(trip.locks?.[slot]);

  return (
    <form
      className="trip-poll-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (kind === "variant") onOpen({ kind: "variant" });
        else if (kind === "lock") onOpen({ kind: slotLocked ? "unlock" : "lock", slot });
        else onOpen({ kind: "pref", changes: { budgetBand: band } });
      }}
    >
      <div className="choice-wrap">
        <button type="button" className={`filter-chip${kind === "lock" ? " selected" : ""}`} onClick={() => setKind("lock")}>
          <Lock size={13} /> Lock a pick
        </button>
        <button type="button" className={`filter-chip${kind === "budget" ? " selected" : ""}`} onClick={() => setKind("budget")}>
          <Wallet size={13} /> Change the budget
        </button>
        {hasVariants && (
          <button
            type="button"
            className={`filter-chip${kind === "variant" ? " selected" : ""}`}
            onClick={() => setKind("variant")}
          >
            <Vote size={13} /> Choose a version
          </button>
        )}
      </div>

      {kind === "lock" && (
        <label>
          Which part?
          <select value={slot} onChange={(event) => setSlot(event.target.value as PlaceSlot)}>
            {PLACE_SLOTS.map((value) => (
              <option key={value} value={value}>
                {SLOT_LABELS[value]}
                {trip.locks?.[value] ? " (locked)" : ""}
              </option>
            ))}
          </select>
        </label>
      )}

      {kind === "budget" && (
        <div className="choice-wrap">
          {(Object.keys(BUDGET_LABELS) as BudgetBand[])
            .filter((value) => value !== trip.preferences.budget_band)
            .map((value) => (
              <button
                key={value}
                type="button"
                className={`filter-chip${band === value ? " selected" : ""}`}
                onClick={() => setBand(value)}
              >
                {BUDGET_LABELS[value]}
              </button>
            ))}
        </div>
      )}

      {kind === "variant" && (
        <p className="trip-mini-text">
          Everyone votes between{" "}
          {Object.entries(trip.variants ?? {})
            .map(([name, value]) => `${BUDGET_LABELS[name as BudgetBand] ?? name} (${formatMoney(value?.cost_per_person)} pp)`)
            .join(", ")}
          .
        </p>
      )}

      <button type="submit" className="button button-dark" disabled={busy}>
        {busy ? <Loader2 size={14} className="animate-spin" /> : kind === "lock" && slotLocked ? <Unlock size={14} /> : <Vote size={14} />}
        {kind === "lock" ? (slotLocked ? `Ask to unlock ${SLOT_LABELS[slot]}` : `Ask to lock ${SLOT_LABELS[slot]}`) : "Start the poll"}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Reminders
// ---------------------------------------------------------------------------

export function TripReminders({
  reminders,
  viewerId,
  loading,
}: {
  reminders: Reminder[];
  viewerId: string | null;
  loading: boolean;
}) {
  const mine = reminders.filter(
    (reminder) => !reminder.member_ids || reminder.member_ids.some((id) => String(id) === viewerId),
  );
  if (loading) return <p className="trip-mini-text">Loading reminders…</p>;
  if (mine.length === 0) return <p className="trip-mini-text">No reminders yet. They appear once the plan is drafted.</p>;
  return (
    <ol className="trip-reminders">
      {mine.map((reminder) => (
        <li key={`${reminder.at}-${reminder.kind}-${reminder.item_id ?? ""}`}>
          <AlarmClock size={14} aria-hidden="true" />
          <div>
            <strong>{formatTripDateTime(reminder.at)}</strong>
            <span>
              {reminder.item_id ? <a href={`#trip-item-${reminder.item_id}`}>{reminder.text}</a> : reminder.text}
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}

// ---------------------------------------------------------------------------
// Mini map: where the picks are, relative to the venue
// ---------------------------------------------------------------------------

const MAP_W = 320;
const MAP_H = 220;
const MAP_PAD = 26;

export function TripMiniMap({ trip }: { trip: Trip }) {
  const pins = (trip.map ?? []).filter((pin) => Number.isFinite(pin.lat) && Number.isFinite(pin.lng));
  const venue = pins.find((pin) => pin.item_id === null) ?? {
    item_id: null,
    slot: "venue",
    name: trip.event.venue_name,
    lat: trip.event.venue_lat,
    lng: trip.event.venue_lng,
  };
  if (pins.length < 2 || !Number.isFinite(venue.lat)) return null;

  // Equirectangular projection around the venue, which is plenty at city scale.
  const cos = Math.cos((venue.lat * Math.PI) / 180);
  const points = pins.map((pin) => ({
    ...pin,
    x: (pin.lng - venue.lng) * cos,
    y: -(pin.lat - venue.lat),
  }));
  const span = Math.max(
    ...points.map((point) => Math.abs(point.x)),
    ...points.map((point) => Math.abs(point.y)),
    0.002,
  );
  const scale = Math.min((MAP_W / 2 - MAP_PAD) / span, (MAP_H / 2 - MAP_PAD) / span);
  const kmAcross = (span * 2 * 111).toFixed(1);

  return (
    <figure className="trip-map">
      <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} role="img" aria-label="Where the plan's places are, relative to the venue">
        <rect x="0" y="0" width={MAP_W} height={MAP_H} rx="14" className="trip-map-bg" />
        <circle cx={MAP_W / 2} cy={MAP_H / 2} r={(MAP_H / 2 - MAP_PAD) / 2} className="trip-map-ring" />
        <circle cx={MAP_W / 2} cy={MAP_H / 2} r={MAP_H / 2 - MAP_PAD} className="trip-map-ring" />
        {points.map((point) => {
          const cx = MAP_W / 2 + point.x * scale;
          const cy = MAP_H / 2 + point.y * scale;
          const isVenue = point.item_id === null;
          const content = (
            <g className={`trip-map-pin ${isVenue ? "venue" : `slot-${point.slot}`}`}>
              <title>{isVenue ? `${point.name} (venue)` : `${point.name} · ${SLOT_LABELS[point.slot] ?? point.slot}`}</title>
              <circle cx={cx} cy={cy} r={isVenue ? 8 : 6} />
              {isVenue && (
                <text x={cx} y={cy - 13} textAnchor="middle">
                  Venue
                </text>
              )}
            </g>
          );
          return isVenue ? (
            <g key="venue">{content}</g>
          ) : (
            <a key={`${point.item_id}-${point.slot}`} href={`#trip-item-${point.item_id}`}>
              {content}
            </a>
          );
        })}
      </svg>
      <figcaption className="trip-map-legend">
        <span className="venue">Venue</span>
        <span className="slot-stay">Stay</span>
        <span className="slot-food">Food</span>
        <span className="slot-explore">Explore</span>
        <span className="trip-mini-text">About {kmAcross} km across</span>
      </figcaption>
    </figure>
  );
}

export function formatBudgetBand(band: string): string {
  return BUDGET_LABELS[band as BudgetBand] ?? band;
}

