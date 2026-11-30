import type { Money, PendingJob, PlaceSlot, Price, Slot, TripItem } from "../api/tripApi";

/*
 * Formatting for trip data. Trip times are India time without a zone ("2026-10-07 19:00"),
 * so they are read as text and never passed through new Date(), which would shift them.
 */

export const PLACE_SLOTS: PlaceSlot[] = ["stay", "before_show", "after_show", "explore"];

export const SLOT_LABELS: Record<Slot | string, string> = {
  travel_in: "Getting there",
  stay: "Stay",
  before_show: "Before the show",
  show: "The show",
  after_show: "After the show",
  return: "Getting back",
  explore: "Explore",
  travel_out: "Heading home",
};

export const BUDGET_LABELS = {
  budget: "Budget",
  balanced: "Balanced",
  premium: "Premium",
} as const;

export const CONFIDENCE_LABELS: Record<string, string> = {
  estimate: "Estimate",
  range: "Price range",
  verified: "Verified",
};

export function isPlaceSlot(slot: string): slot is PlaceSlot {
  return (PLACE_SLOTS as string[]).includes(slot);
}

const TRIP_TIME = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/;

interface TripTimeParts {
  date: string;
  year: number;
  month: number;
  day: number;
  hour: number | null;
  minute: number | null;
}

export function parseTripTime(value: string | null | undefined): TripTimeParts | null {
  if (!value) return null;
  const match = TRIP_TIME.exec(value.trim());
  if (!match) return null;
  const [, y, m, d, hh, mm] = match;
  return {
    date: `${y}-${m}-${d}`,
    year: Number(y),
    month: Number(m),
    day: Number(d),
    hour: hh === undefined ? null : Number(hh),
    minute: mm === undefined ? null : Number(mm),
  };
}

/** "19:00" → "7:00 pm" */
export function formatTripClock(value: string | null | undefined): string | null {
  const parts = parseTripTime(value);
  if (!parts || parts.hour === null || parts.minute === null) return null;
  const suffix = parts.hour >= 12 ? "pm" : "am";
  const hour = parts.hour % 12 || 12;
  return `${hour}:${String(parts.minute).padStart(2, "0")} ${suffix}`;
}

function utcDate(parts: { year: number; month: number; day: number }, offsetDays = 0): Date {
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day + offsetDays));
}

/** "2026-10-07 …" → "Wed, 7 Oct" */
export function formatTripDate(value: string | null | undefined, offsetDays = 0): string | null {
  const parts = parseTripTime(value);
  if (!parts) return null;
  return utcDate(parts, offsetDays).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** "Wed, 7 Oct · 7:00 pm" */
export function formatTripDateTime(value: string | null | undefined): string {
  const date = formatTripDate(value);
  const clock = formatTripClock(value);
  if (date && clock) return `${date} · ${clock}`;
  return date ?? clock ?? "";
}

/** Whole days between two trip times (b − a), by calendar date. */
export function tripDayDiff(a: string | null | undefined, b: string | null | undefined): number {
  const pa = parseTripTime(a);
  const pb = parseTripTime(b);
  if (!pa || !pb) return 0;
  return Math.round((utcDate(pb).getTime() - utcDate(pa).getTime()) / 86_400_000);
}

export function dayHeading(day: number, showDay: string): { title: string; date: string | null } {
  const date = formatTripDate(showDay, day);
  if (day === 0) return { title: "Show day", date };
  if (day < 0) return { title: day === -1 ? "Day before" : `${-day} days before`, date };
  return { title: `Day ${day + 1}`, date };
}

export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export function formatMoney(money: Money | null | undefined): string {
  if (!money) return "—";
  if (money.max <= 0 && money.min <= 0) return "₹0";
  if (money.min === money.max) return formatInr(money.min);
  return `${formatInr(money.min)}–${formatInr(money.max)}`;
}

const UNIT_LABELS: Record<string, string> = {
  night: "/ night",
  person: "/ person",
  trip: "for the trip",
};

export function formatPrice(price: Price): string {
  const amount =
    price.min === price.max
      ? `from ${formatInr(price.min)}`
      : `${formatInr(price.min)}–${formatInr(price.max)}`;
  const unit = UNIT_LABELS[price.unit] ?? "";
  return unit ? `${amount} ${unit}` : amount;
}

/** Jobs that are queued or running now. Jobs scheduled for later do not block editing. */
export function activeJobs(jobs: PendingJob[] | null | undefined, now = Date.now()): PendingJob[] {
  return (jobs ?? []).filter((job) => {
    if (["done", "failed", "cancelled"].includes(job.status)) return false;
    if (!job.run_after) return true;
    const at = Date.parse(job.run_after);
    return Number.isNaN(at) || at <= now + 60_000;
  });
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return "";
  const minutes = Math.round((Date.now() - at) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} d ago`;
  return new Date(at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDeadline(iso: string | null | undefined): string {
  if (!iso) return "";
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return "";
  const minutes = Math.round((at - Date.now()) / 60_000);
  if (minutes <= 0) return "closing now";
  if (minutes < 60) return `closes in ${minutes} min`;
  return `closes in ${Math.round(minutes / 60)} h`;
}

/** Only absolute https links are rendered as anchors. */
export function safeHttpsUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function itemTimeRange(item: TripItem): string {
  const start = formatTripClock(item.start);
  const end = formatTripClock(item.end);
  if (item.slot === "travel_in" && !start && end) return `Arrive by ${end}`;
  if (item.slot === "travel_out" && start && !end) return `Leave after ${start}`;
  if (item.slot === "stay") {
    const nights = tripDayDiff(item.start, item.end);
    const checkIn = start ? `Check-in ${start}` : "";
    return nights > 0 ? `${checkIn}${checkIn ? " · " : ""}${nights} night${nights === 1 ? "" : "s"}` : checkIn;
  }
  if (start && end) return `${start} – ${end}`;
  return start ?? end ?? "";
}

/** "user:7" → 7, other authors → null */
export function authorUserId(addedBy: string): number | null {
  const match = /^user:(\d+)$/.exec(addedBy);
  return match ? Number(match[1]) : null;
}
