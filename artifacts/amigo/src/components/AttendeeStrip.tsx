import { useState } from "react";
import { Users, Eye } from "lucide-react";
import { useEventAttendees } from "../hooks/use-connections";
import { ProfileModal } from "./ProfileModal";
import { Avatar } from "./amigo-ui";

/**
 * Horizontal strip of attendee avatars for a given event.
 * Clicking any avatar opens that person's profile modal.
 */
export function AttendeeStrip({
  eventId,
  onRequestSent,
}: {
  eventId: string;
  onRequestSent?: () => void;
}) {
  const { data: attendees, isLoading, isError } = useEventAttendees(eventId);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="attendee-strip-skeleton">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className="attendee-skeleton-dot" />
        ))}
      </div>
    );
  }

  if (isError || !attendees?.length) {
    return (
      <div className="attendee-strip-empty">
        <Users size={18} />
        <span>No attendees visible yet. Be the first to opt in!</span>
      </div>
    );
  }

  return (
    <>
      <div className="attendee-strip">
        <div className="attendee-strip-heading">
          <Eye size={16} />
          <span>{attendees.length} {attendees.length === 1 ? "person" : "people"} going</span>
        </div>

        <div className="attendee-strip-avatars">
          {attendees.map((person) => (
            <button
              key={person.id}
              type="button"
              className="attendee-strip-avatar"
              onClick={() => setSelectedUserId(person.id)}
              aria-label={`View ${person.name}'s profile`}
            >
              <Avatar
                person={{
                  id: person.id,
                  name: person.name,
                  avatarUrl: person.avatarUrl,
                }}
                size="sm"
              />
              <span className="attendee-strip-name">{person.name.split(" ")[0]}</span>
            </button>
          ))}
        </div>
      </div>

      {selectedUserId && (
        <ProfileModal
          userId={selectedUserId}
          eventId={eventId}
          onClose={() => setSelectedUserId(null)}
          onRequestSent={() => {
            onRequestSent?.();
          }}
        />
      )}
    </>
  );
}
