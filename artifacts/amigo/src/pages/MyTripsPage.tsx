import { Link } from "wouter";
import { toast } from "sonner";
import { ArrowRight, Luggage, MapPin, Trash2 } from "lucide-react";
import { EmptyState, ErrorState, LoadingRows } from "../components/amigo-ui";
import { tripErrorMessage } from "../api/tripApi";
import { useEraseTripData, useMyTrips } from "../hooks/use-trips";
import { formatRelativeTime } from "../lib/tripFormat";

export default function MyTripsPage() {
  const trips = useMyTrips();
  const erase = useEraseTripData();
  const list = [...(trips.data?.trips ?? [])].sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""));

  const eraseEverything = () => {
    if (
      !window.confirm(
        "Delete all your trip data?\n\nThis permanently deletes your planner chats and takes you off every trip. It can't be undone.",
      )
    ) {
      return;
    }
    erase.mutate(undefined, {
      onSuccess: (result) =>
        toast.success(
          `Deleted ${result.messages_deleted} message${result.messages_deleted === 1 ? "" : "s"} and left ${result.memberships_removed} trip${result.memberships_removed === 1 ? "" : "s"}.`,
        ),
      onError: (error) => toast.error(tripErrorMessage(error)),
    });
  };

  return (
    <main className="page-shell content-page narrow-page my-trips-page">
      <header className="trips-title fade-up">
        <span className="eyebrow">
          <Luggage size={12} /> Trips
        </span>
        <h1 className="display">Your trips.</h1>
        <p>Every plan you&apos;ve made around an event, solo or with your amigos.</p>
        <Link href="/events" className="button button-dark">
          Find an event to plan around <ArrowRight size={15} />
        </Link>
      </header>

      {trips.isLoading ? (
        <LoadingRows />
      ) : trips.isError ? (
        <>
          <ErrorState retry={() => void trips.refetch()} />
          <p className="subtle trip-error-detail">{tripErrorMessage(trips.error)}</p>
        </>
      ) : list.length === 0 ? (
        <EmptyState
          title="No trips yet"
          text="Open any event and tap “Make a plan around it”. The planner sorts travel, a hotel and food for you."
          href="/events"
          cta="Browse events"
        />
      ) : (
        <ul className="trip-list">
          {list.map((trip) => (
            <li key={trip.trip_id}>
              <Link href={`/trips/${encodeURIComponent(trip.trip_id)}`} className="trip-list-row">
                <span className="trip-list-mark" aria-hidden="true">
                  <Luggage size={18} />
                </span>
                <span className="trip-list-copy">
                  <strong>{trip.title}</strong>
                  <span>
                    <MapPin size={12} /> {trip.city}
                    {trip.updated_at && <> · updated {formatRelativeTime(trip.updated_at)}</>}
                  </span>
                </span>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <section className="trip-danger-zone">
        <h2>Your trip data</h2>
        <p>
          Delete your planner chats and leave every trip. Trips that still have other people stay with them.
        </p>
        <button type="button" className="button button-light" onClick={eraseEverything} disabled={erase.isPending}>
          <Trash2 size={14} /> {erase.isPending ? "Deleting…" : "Delete my trip data"}
        </button>
      </section>
    </main>
  );
}
