import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CalendarDays, Check, Leaf, Loader2, MapPin, Sparkles, UserRound, Users } from "lucide-react";
import { EmptyState, ErrorState, LoadingRows } from "../components/amigo-ui";
import { eventApi, parseEventDate } from "../api/eventApi";
import { tripErrorMessage, tripErrorStatus, type BudgetBand, type CreateTripRequest, type TripLang } from "../api/tripApi";
import { useCreateTrip, useMyConnections, useMyProfileCity } from "../hooks/use-trips";
import { BUDGET_LABELS } from "../lib/tripFormat";

const MAX_COMPANIONS = 9; // 10 people per trip, the creator included
const CITY = /^[\p{L}\p{M}][\p{L}\p{M} .,'()-]{1,79}$/u;
const INTEREST = /^[\p{L}\p{M}][\p{L}\p{M} &'-]{0,39}$/u;

const BUDGET_HINTS: Record<BudgetBand, string> = {
  budget: "Up to 3★, about ₹6,000 per person",
  balanced: "3–4★, about ₹15,000 per person",
  premium: "4★ and up",
};

const LANGS: { value: TripLang; label: string }[] = [
  { value: "en", label: "English" },
  { value: "hinglish", label: "Hinglish" },
  { value: "hi", label: "हिन्दी" },
];

function cleanCity(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function parseInterests(value: string): { list: string[]; invalid: string[] } {
  const list: string[] = [];
  const invalid: string[] = [];
  for (const raw of value.split(",")) {
    const interest = raw.trim().replace(/\s+/g, " ").toLowerCase();
    if (!interest) continue;
    if (!INTEREST.test(interest)) invalid.push(interest);
    else if (!list.includes(interest)) list.push(interest);
  }
  return { list, invalid };
}

export default function PlanTripPage() {
  const { eventId = "" } = useParams<{ eventId: string }>();
  const [, navigate] = useLocation();

  const eventQuery = useQuery({
    queryKey: ["trips", "event", eventId],
    queryFn: () => eventApi.getEvent(eventId),
    enabled: Boolean(eventId),
    retry: 1,
  });
  const profileCity = useMyProfileCity();
  const connections = useMyConnections();
  const createTrip = useCreateTrip();

  const [originCity, setOriginCity] = useState("");
  const [cityTouched, setCityTouched] = useState(false);
  const [companions, setCompanions] = useState<Record<number, string>>({});
  const [budgetBand, setBudgetBand] = useState<BudgetBand>("balanced");
  const [extraDays, setExtraDays] = useState(0);
  const [vegOnly, setVegOnly] = useState(false);
  const [aloneSafety, setAloneSafety] = useState(false);
  const [interests, setInterests] = useState("");
  const [lang, setLang] = useState<TripLang>("en");
  const [showMore, setShowMore] = useState(false);
  const [hotelMinStars, setHotelMinStars] = useState<number | null>(null);
  const [maxDistanceKm, setMaxDistanceKm] = useState(5);
  const [rooms, setRooms] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState<{ message: string; status: number | null } | null>(null);

  useEffect(() => {
    if (!cityTouched && profileCity.data) setOriginCity(profileCity.data);
  }, [profileCity.data, cityTouched]);

  const selectedIds = Object.keys(companions).map(Number);
  const solo = selectedIds.length === 0;
  const interestList = useMemo(() => parseInterests(interests), [interests]);
  const city = cleanCity(originCity);
  const cityInvalid = city.length > 0 && !CITY.test(city);
  const companionCityInvalid = Object.values(companions).some((value) => {
    const cleaned = cleanCity(value);
    return cleaned.length > 0 && !CITY.test(cleaned);
  });
  const formErrors = [
    !city ? "Add the city you're starting from." : null,
    cityInvalid ? "Use only letters, spaces and . , ' ( ) - in the city name." : null,
    companionCityInvalid ? "Check your amigos' starting cities: letters only." : null,
    interestList.invalid.length > 0 ? `Interests should be short words: “${interestList.invalid[0]}”.` : null,
    interestList.list.length > 10 ? "Pick up to 10 interests." : null,
  ].filter((error): error is string => Boolean(error));

  if (eventQuery.isLoading) {
    return (
      <main className="page-shell content-page narrow-page">
        <LoadingRows />
      </main>
    );
  }

  if (eventQuery.isError || !eventQuery.data) {
    const status = tripErrorStatus(eventQuery.error);
    return (
      <main className="page-shell content-page narrow-page">
        <Link className="back-link" href="/events">
          ← Events
        </Link>
        {status === 404 || status === 403 ? (
          <EmptyState title="Event not found" text="This event may have been removed." href="/events" cta="Browse events" />
        ) : (
          <ErrorState retry={() => void eventQuery.refetch()} />
        )}
      </main>
    );
  }

  const event = eventQuery.data;
  const startsAt = parseEventDate(event.startTime);
  const when = startsAt
    ? startsAt.toLocaleString(undefined, { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })
    : "Date to be announced";
  const eventCity = event.city || event.address || event.venueName;

  const toggleCompanion = (userId: number, city: string | null) => {
    setCompanions((current) => {
      if (userId in current) {
        const { [userId]: _removed, ...rest } = current;
        return rest;
      }
      if (Object.keys(current).length >= MAX_COMPANIONS) return current;
      return { ...current, [userId]: city ?? "" };
    });
  };

  const submit = (formEvent: FormEvent) => {
    formEvent.preventDefault();
    setCityTouched(true);
    if (formErrors.length > 0 || createTrip.isPending) return;
    setSubmitError(null);

    const body: CreateTripRequest = {
      eventId: Number(event.id),
      originCity: city,
      members: selectedIds.map((userId) => {
        const memberCity = cleanCity(companions[userId] ?? "");
        return memberCity ? { userId, originCity: memberCity } : { userId };
      }),
      prefs: {
        budgetBand,
        extraDays,
        vegOnly,
        lang,
        ...(solo && aloneSafety ? { travellingSolo: true } : {}),
        ...(interestList.list.length > 0 ? { interests: interestList.list } : {}),
        ...(showMore && hotelMinStars !== null ? { hotelMinStars } : {}),
        ...(showMore && maxDistanceKm !== 5 ? { maxDistanceKm } : {}),
        ...(showMore && rooms !== null ? { rooms } : {}),
      },
    };
    if (body.members?.length === 0) delete body.members;

    createTrip.mutate(body, {
      onSuccess: (response) => navigate(`/trips/${encodeURIComponent(response.trip_id)}`),
      onError: (error) => setSubmitError({ message: tripErrorMessage(error), status: tripErrorStatus(error) }),
    });
  };

  return (
    <main className="page-shell content-page plan-trip-page">
      <Link className="back-link" href={`/events/${event.id}`}>
        ← Back to the event
      </Link>

      <header className="plan-trip-hero fade-up">
        {event.posterUrl && <img src={event.posterUrl} alt="" />}
        <div>
          <span className="eyebrow">
            <Sparkles size={12} /> Make a plan around it
          </span>
          <h1 className="display">Plan your trip to {event.title}</h1>
          <p className="subtle">
            <CalendarDays size={15} /> {when}
          </p>
          <p className="subtle">
            <MapPin size={15} /> {[event.venueName, eventCity !== event.venueName ? eventCity : null].filter(Boolean).join(", ")}
          </p>
          <p className="plan-trip-lede">
            The planner books nothing. It suggests how to get there, a hotel near the venue, food before and after
            the show, and the way back. Then you chat with it to change anything.
          </p>
        </div>
      </header>

      <form className="form-panel plan-trip-form" onSubmit={submit} noValidate>
        <fieldset>
          <legend>Where are you starting from?</legend>
          <label>
            Your city
            <input
              value={originCity}
              onChange={(changeEvent) => {
                setCityTouched(true);
                setOriginCity(changeEvent.target.value);
              }}
              placeholder="e.g. Pune"
              maxLength={80}
              autoComplete="address-level2"
              aria-invalid={cityTouched && (cityInvalid || !city)}
            />
          </label>
          {profileCity.data && city === profileCity.data && (
            <span className="trip-mini-text">From your profile. Change it if you&apos;re leaving from somewhere else.</span>
          )}
        </fieldset>

        <fieldset>
          <legend>Who&apos;s coming?</legend>
          <div className="choice-wrap">
            <button type="button" className={`filter-chip${solo ? " selected" : ""}`} onClick={() => setCompanions({})}>
              <UserRound size={14} /> Just me
            </button>
            <span className="trip-mini-text">or pick amigos you&apos;re connected with:</span>
          </div>

          {connections.isLoading ? (
            <p className="trip-mini-text">Loading your amigos…</p>
          ) : (connections.data ?? []).length === 0 ? (
            <p className="trip-mini-text">
              Connect with people on Amigo to plan a trip together. <Link href="/my-amigos">My Amigos →</Link>
            </p>
          ) : (
            <div className="plan-companions">
              {(connections.data ?? []).map((connection) => {
                const selected = connection.userId in companions;
                const full = !selected && selectedIds.length >= MAX_COMPANIONS;
                return (
                  <div key={connection.userId} className={`plan-companion${selected ? " selected" : ""}`}>
                    <button
                      type="button"
                      onClick={() => toggleCompanion(connection.userId, connection.city)}
                      disabled={full}
                      aria-pressed={selected}
                    >
                      {connection.profileImageUrl ? (
                        <img className="avatar avatar-sm" src={connection.profileImageUrl} alt="" />
                      ) : (
                        <span className="avatar avatar-sm avatar-fallback" aria-hidden="true">
                          {connection.name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <span>
                        <strong>{connection.name}</strong>
                        {connection.city && <small>{connection.city}</small>}
                      </span>
                      {selected && <Check size={15} aria-hidden="true" />}
                    </button>
                    {selected && (
                      <input
                        value={companions[connection.userId] ?? ""}
                        onChange={(changeEvent) =>
                          setCompanions((current) => ({ ...current, [connection.userId]: changeEvent.target.value }))
                        }
                        placeholder="Starting city (optional)"
                        maxLength={80}
                        aria-label={`${connection.name}'s starting city`}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {!solo && (
            <span className="trip-mini-text">
              <Users size={12} /> {selectedIds.length + 1} people. Everyone can edit the plan and vote on it.
            </span>
          )}
        </fieldset>

        <fieldset>
          <legend>Budget</legend>
          <div className="plan-budget">
            {(Object.keys(BUDGET_LABELS) as BudgetBand[]).map((band) => (
              <button
                key={band}
                type="button"
                className={`plan-budget-option${budgetBand === band ? " selected" : ""}`}
                onClick={() => setBudgetBand(band)}
                aria-pressed={budgetBand === band}
              >
                <strong>{BUDGET_LABELS[band]}</strong>
                <span>{BUDGET_HINTS[band]}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Stay on after the show?</legend>
          <div className="choice-wrap">
            {[0, 1, 2, 3, 4].map((days) => (
              <button
                key={days}
                type="button"
                className={`filter-chip${extraDays === days ? " selected" : ""}`}
                onClick={() => setExtraDays(days)}
                aria-pressed={extraDays === days}
              >
                {days === 0 ? "Head back next day" : `+${days} day${days > 1 ? "s" : ""} to explore`}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="form-two">
          <label>
            Things you like (optional)
            <input
              value={interests}
              onChange={(changeEvent) => setInterests(changeEvent.target.value)}
              placeholder="museum, street food, fort"
              maxLength={400}
            />
          </label>
          <label>
            Planner&apos;s language
            <select value={lang} onChange={(changeEvent) => setLang(changeEvent.target.value as TripLang)}>
              {LANGS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="check-label">
          <input type="checkbox" checked={vegOnly} onChange={(changeEvent) => setVegOnly(changeEvent.target.checked)} />
          <Leaf size={14} /> Vegetarian food only
        </label>

        {solo && (
          <label className="check-label">
            <input
              type="checkbox"
              checked={aloneSafety}
              onChange={(changeEvent) => setAloneSafety(changeEvent.target.checked)}
            />
            Travelling alone: keep the hotel close and plan a cab back after the show
          </label>
        )}

        <button type="button" className="trip-text-button" onClick={() => setShowMore((open) => !open)} aria-expanded={showMore}>
          {showMore ? "Fewer options" : "More options: hotel stars, distance, rooms"}
        </button>

        {showMore && (
          <div className="plan-more">
            <label>
              Hotel stars
              <select
                value={hotelMinStars ?? ""}
                onChange={(changeEvent) =>
                  setHotelMinStars(changeEvent.target.value ? Number(changeEvent.target.value) : null)
                }
              >
                <option value="">Any (from the budget)</option>
                {[2, 3, 4, 5].map((stars) => (
                  <option key={stars} value={stars}>
                    {stars}★ or more
                  </option>
                ))}
              </select>
            </label>
            <label>
              Hotel within {maxDistanceKm} km of the venue
              <input
                type="range"
                min={0.5}
                max={20}
                step={0.5}
                value={maxDistanceKm}
                onChange={(changeEvent) => setMaxDistanceKm(Number(changeEvent.target.value))}
              />
            </label>
            {!solo && (
              <label>
                Rooms
                <select
                  value={rooms ?? ""}
                  onChange={(changeEvent) => setRooms(changeEvent.target.value ? Number(changeEvent.target.value) : null)}
                >
                  <option value="">Automatic (2 people per room)</option>
                  {Array.from({ length: selectedIds.length + 1 }, (_, index) => index + 1).map((count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}

        {cityTouched && formErrors.length > 0 && (
          <ul className="plan-errors" role="alert">
            {formErrors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        )}

        {submitError && (
          <div className="plan-submit-error" role="alert">
            <AlertTriangle size={16} aria-hidden="true" />
            <div>
              <strong>
                {submitError.status === 503 || submitError.status === 404
                  ? "Trip planning isn't available for this event yet"
                  : submitError.status === 429
                    ? "Slow down a little"
                    : "We couldn't start the plan"}
              </strong>
              <span>{submitError.message}</span>
            </div>
          </div>
        )}

        <button type="submit" className="button button-coral plan-submit" disabled={createTrip.isPending}>
          {createTrip.isPending ? (
            <>
              <Loader2 size={16} className="animate-spin" /> Starting the planner…
            </>
          ) : (
            <>
              <Sparkles size={16} /> Plan my trip
            </>
          )}
        </button>
      </form>
    </main>
  );
}
