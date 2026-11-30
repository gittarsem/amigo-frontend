import { useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  BedDouble,
  Car,
  Compass,
  ExternalLink,
  Lock,
  MapPin,
  Plane,
  Sparkles,
  Star,
  ThumbsDown,
  ThumbsUp,
  Ticket,
  Train,
  Trash2,
  Utensils,
} from "lucide-react";
import type { PlaceSlot, Trip, TripItem } from "../../api/tripApi";
import {
  CONFIDENCE_LABELS,
  SLOT_LABELS,
  authorUserId,
  formatPrice,
  isPlaceSlot,
  itemTimeRange,
  safeHttpsUrl,
} from "../../lib/tripFormat";

function SlotIcon({ item }: { item: TripItem }) {
  const size = 16;
  switch (item.slot) {
    case "travel_in":
    case "travel_out":
      return item.mode === "flight" ? <Plane size={size} /> : <Train size={size} />;
    case "stay":
      return <BedDouble size={size} />;
    case "show":
      return <Ticket size={size} />;
    case "return":
      return <Car size={size} />;
    case "explore":
      return <Compass size={size} />;
    default:
      return <Utensils size={size} />;
  }
}

export interface ItemCardActions {
  disabled: boolean;
  onVote: (item: TripItem, value: 1 | -1 | 0) => void;
  onRemove: (item: TripItem) => void;
  onMove: (item: TripItem, change: { slot?: PlaceSlot; day?: number; start?: string }) => void;
}

interface TripItemCardProps {
  item: TripItem;
  trip: Trip;
  viewerId: string | null;
  memberName: (userId: number | null | undefined) => string | null;
  actions: ItemCardActions;
}

export function TripItemCard({ item, trip, viewerId, memberName, actions }: TripItemCardProps) {
  const [moving, setMoving] = useState(false);
  const editable = isPlaceSlot(item.slot);
  const locked = item.locked || Boolean(trip.locks?.[item.slot]);
  const group = trip.members.length > 1;
  const myVote = viewerId ? item.votes?.by?.[viewerId] ?? 0 : 0;
  const photo = safeHttpsUrl(item.place?.photo);
  const mapsUrl = safeHttpsUrl(item.place?.maps_url);
  const legOwner = item.member_id !== null ? memberName(item.member_id) : null;
  const author = authorUserId(item.added_by);
  const timeRange = itemTimeRange(item);
  const bookLinks: { key: string; label: string; href: string }[] = [];
  for (const link of item.book ?? []) {
    // tracked_url is the backend's click-tracking link; url is the partner page itself.
    const href = safeHttpsUrl(link.tracked_url) ?? safeHttpsUrl(link.url);
    if (href) bookLinks.push({ key: `${link.provider}-${href}`, label: link.label || "Book", href });
  }

  return (
    <article className={`trip-item slot-${item.slot}${locked ? " is-locked" : ""}`} id={`trip-item-${item.item_id}`}>
      <div className="trip-item-time">
        <span className="trip-item-icon" aria-hidden="true">
          <SlotIcon item={item} />
        </span>
      </div>

      <div className="trip-item-body">
        <div className="trip-item-head">
          <div className="trip-item-labels">
            <span className="trip-slot-chip">{SLOT_LABELS[item.slot] ?? item.slot_label}</span>
            {timeRange && <span className="trip-item-when">{timeRange}</span>}
            {item.fixed && <span className="trip-mini-badge">Pinned time</span>}
            {locked && (
              <span className="trip-mini-badge locked" title="Locked by a group vote">
                <Lock size={11} /> Locked by a group vote
              </span>
            )}
          </div>
          {legOwner && group && <span className="trip-item-owner">{legOwner}&apos;s journey</span>}
        </div>

        <div className="trip-item-main">
          <div className="trip-item-copy">
            <h4>{item.title}</h4>
            {item.why && (
              <p className="trip-item-why">
                <Sparkles size={13} aria-hidden="true" /> {item.why}
              </p>
            )}
            {item.note && <p className="trip-item-note">“{item.note}”</p>}

            {item.place && (
              <div className="trip-place-facts">
                {item.place.stars ? (
                  <span>
                    <Star size={12} aria-hidden="true" /> {item.place.stars}-star
                  </span>
                ) : null}
                {item.place.cuisine && <span>{item.place.cuisine}</span>}
                {item.place.veg && <span className="veg">Veg</span>}
                {Number.isFinite(item.place.km_to_venue) && item.slot !== "show" && (
                  <span>{item.place.km_to_venue.toFixed(1)} km from venue</span>
                )}
                {item.place.guest_rating ? <span>{item.place.guest_rating.toFixed(1)} guest rating</span> : null}
                {item.place.reviews ? <span>{item.place.reviews.toLocaleString("en-IN")} reviews</span> : null}
              </div>
            )}

            {item.flight && (
              <p className="trip-item-transport">
                {item.flight.airline} {item.flight.flight_number} · {item.flight.from} → {item.flight.to}
                {item.flight.stops > 0 ? ` · ${item.flight.stops} stop${item.flight.stops > 1 ? "s" : ""}` : " · non-stop"}
              </p>
            )}

            {item.warnings?.length > 0 && (
              <ul className="trip-item-warnings">
                {item.warnings.map((warning) => (
                  <li key={warning}>
                    <AlertTriangle size={13} aria-hidden="true" /> {warning}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {photo && <img className="trip-item-photo" src={photo} alt="" loading="lazy" />}
        </div>

        <div className="trip-item-foot">
          <div className="trip-item-price">
            {item.price ? (
              <>
                <strong>{formatPrice(item.price)}</strong>
                <span className={`trip-confidence ${item.price.confidence}`}>
                  {CONFIDENCE_LABELS[item.price.confidence] ?? item.price.confidence}
                </span>
                {item.price.refundable === true && <span className="trip-mini-text">Refundable</span>}
              </>
            ) : (
              item.slot !== "show" && <span className="trip-mini-text">No price estimate</span>
            )}
          </div>

          <div className="trip-item-actions">
            {mapsUrl && (
              <a className="trip-link-button" href={mapsUrl} target="_blank" rel="noopener noreferrer">
                <MapPin size={13} /> Map
              </a>
            )}
            {bookLinks.map((link) => (
              <a key={link.key} className="trip-book-button" href={link.href} target="_blank" rel="noopener noreferrer">
                {link.label} <ExternalLink size={12} />
              </a>
            ))}
          </div>
        </div>

        {(editable || group) && (
          <div className="trip-item-tools">
            {group && editable && (
              <div className="trip-votes" role="group" aria-label="Vote on this pick">
                <button
                  type="button"
                  className={myVote === 1 ? "active up" : ""}
                  aria-pressed={myVote === 1}
                  onClick={() => actions.onVote(item, myVote === 1 ? 0 : 1)}
                >
                  <ThumbsUp size={13} /> {item.votes?.up ?? 0}
                </button>
                <button
                  type="button"
                  className={myVote === -1 ? "active down" : ""}
                  aria-pressed={myVote === -1}
                  onClick={() => actions.onVote(item, myVote === -1 ? 0 : -1)}
                >
                  <ThumbsDown size={13} /> {item.votes?.down ?? 0}
                </button>
              </div>
            )}

            {editable && (
              <div className="trip-edit-tools">
                {author !== null && group && (
                  <span className="trip-mini-text">Added by {memberName(author) ?? "a member"}</span>
                )}
                {item.slot !== "stay" && (
                  <button
                    type="button"
                    className="trip-text-button"
                    disabled={actions.disabled || locked}
                    onClick={() => setMoving((open) => !open)}
                    aria-expanded={moving}
                  >
                    <ArrowRightLeft size={13} /> Move
                  </button>
                )}
                <button
                  type="button"
                  className="trip-text-button danger"
                  disabled={actions.disabled || locked}
                  onClick={() => actions.onRemove(item)}
                >
                  <Trash2 size={13} /> Remove
                </button>
              </div>
            )}
          </div>
        )}

        {moving && editable && item.slot !== "stay" && (
          <MoveItemForm
            item={item}
            extraDays={trip.preferences.extra_days}
            disabled={actions.disabled || locked}
            onCancel={() => setMoving(false)}
            onSubmit={(change) => {
              actions.onMove(item, change);
              setMoving(false);
            }}
          />
        )}
      </div>
    </article>
  );
}

const MOVABLE_SLOTS: { value: PlaceSlot; label: string }[] = [
  { value: "before_show", label: SLOT_LABELS.before_show },
  { value: "after_show", label: SLOT_LABELS.after_show },
  { value: "explore", label: SLOT_LABELS.explore },
];

function MoveItemForm({
  item,
  extraDays,
  disabled,
  onCancel,
  onSubmit,
}: {
  item: TripItem;
  extraDays: number;
  disabled: boolean;
  onCancel: () => void;
  onSubmit: (change: { slot?: PlaceSlot; day?: number; start?: string }) => void;
}) {
  const [slot, setSlot] = useState<PlaceSlot>(isPlaceSlot(item.slot) ? item.slot : "before_show");
  const [day, setDay] = useState<number>(item.slot === "explore" ? Math.max(1, item.day) : 1);
  const [start, setStart] = useState("");
  const exploreDays = Array.from({ length: Math.max(0, extraDays) }, (_, index) => index + 1);
  const exploreUnavailable = slot === "explore" && exploreDays.length === 0;

  const change: { slot?: PlaceSlot; day?: number; start?: string } = {};
  if (slot !== item.slot) change.slot = slot;
  if (slot === "explore" && (item.slot !== "explore" || day !== item.day)) change.day = day;
  if (start) change.start = start;
  const hasChange = Object.keys(change).length > 0;

  return (
    <form
      className="trip-move-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (hasChange && !exploreUnavailable) onSubmit(change);
      }}
    >
      <label>
        Move to
        <select value={slot} onChange={(event) => setSlot(event.target.value as PlaceSlot)}>
          {MOVABLE_SLOTS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      {slot === "explore" && exploreDays.length > 0 && (
        <label>
          Day
          <select value={day} onChange={(event) => setDay(Number(event.target.value))}>
            {exploreDays.map((value) => (
              <option key={value} value={value}>
                Day {value + 1}
              </option>
            ))}
          </select>
        </label>
      )}

      <label>
        Start at (optional)
        <input type="time" value={start} onChange={(event) => setStart(event.target.value)} />
      </label>

      {exploreUnavailable && (
        <p className="trip-mini-text">Add an extra day to the trip first (ask the planner in the chat).</p>
      )}

      <div className="trip-move-actions">
        <button type="button" className="button button-light" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="button button-dark" disabled={disabled || !hasChange || exploreUnavailable}>
          Move
        </button>
      </div>
    </form>
  );
}
