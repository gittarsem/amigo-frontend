import { Link } from "wouter";
import { Check, Inbox, Loader2, X } from "lucide-react";
import {
  useAcceptJoinRequestMutation,
  useEventJoinRequests,
  useRejectJoinRequestMutation,
} from "../hooks/use-events";
import { Avatar } from "./amigo-ui";

/**
 * Creator-facing join request management panel on the Event Details page.
 * Displays Pending, Accepted, and Rejected requests and allows Accept / Reject.
 */
export function EventJoinRequestsManager({
  eventId,
  isCapacityFull = false,
  availableSlots = null,
}: {
  eventId: string;
  isCapacityFull?: boolean;
  availableSlots?: number | null;
}) {
  const { data: requests, isLoading, isError, refetch } = useEventJoinRequests(
    eventId,
    true,
  );
  const acceptMutation = useAcceptJoinRequestMutation(eventId);
  const rejectMutation = useRejectJoinRequestMutation(eventId);

  if (isLoading) {
    return (
      <div className="requests-panel-loading">
        <Loader2 size={22} className="animate-spin" />
        <span>Loading join requests…</span>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="requests-panel-empty">
        <span>We couldn&apos;t load join requests right now.</span>
        <button
          type="button"
          className="button button-light"
          onClick={() => void refetch()}
        >
          Try again
        </button>
      </div>
    );
  }

  if (!requests?.length) {
    return (
      <div className="requests-panel-empty">
        <Inbox size={26} />
        <span>No join requests for this event yet.</span>
      </div>
    );
  }

  const isMutating = acceptMutation.isPending || rejectMutation.isPending;

  return (
    <div className="requests-panel">
      <div className="requests-section">
        <h3 className="requests-section-title">
          <Inbox size={16} />
          Join Requests ({requests.length})
        </h3>

        {requests.map((req) => {
          const displayName =
            `${req.firstName ?? ""} ${req.lastName ?? ""}`.trim() ||
            req.userName ||
            "Member";
          const statusKey = req.status.toLowerCase();

          return (
            <div key={req.id} className="request-row">
              <Link
                href={`/profile/${encodeURIComponent(req.userName)}`}
                className="request-row-profile"
              >
                <Avatar
                  person={{
                    id: req.userId,
                    name: displayName,
                    profileImageUrl: req.profileImageUrl,
                  }}
                  size="sm"
                />
                <div className="request-row-copy">
                  <strong>{displayName}</strong>
                  <span className="subtle">@{req.userName}</span>
                  {req.message && (
                    <span className="request-row-message">{req.message}</span>
                  )}
                </div>
              </Link>

              <div className="request-row-actions">
                {req.status === "PENDING" ? (
                  <>
                    <button
                      type="button"
                      className="button button-dark request-btn-accept"
                      disabled={isMutating}
                      onClick={() => acceptMutation.mutate(req.id)}
                    >
                      <Check size={15} />
                      Accept
                    </button>
                    <button
                      type="button"
                      className="button button-light request-btn-reject"
                      disabled={isMutating}
                      onClick={() => rejectMutation.mutate(req.id)}
                    >
                      <X size={15} />
                      Reject
                    </button>
                  </>
                ) : (
                  <span className={`request-status-label ${statusKey}`}>
                    {req.status === "ACCEPTED" ? "Accepted" : "Rejected"}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
