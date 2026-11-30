import { Link } from "wouter";
import { Check, Inbox, Loader2, X } from "lucide-react";
import {
  useAcceptJoinRequestMutation,
  useEventJoinRequests,
  useRejectJoinRequestMutation,
} from "../hooks/use-events";
import { Avatar, EmptyState, ErrorState, LoadingRows } from "./amigo-ui";

export function EventJoinRequestsPanel({ eventId }: { eventId: string }) {
  const requestsQuery = useEventJoinRequests(eventId, true);
  const acceptMutation = useAcceptJoinRequestMutation(eventId);
  const rejectMutation = useRejectJoinRequestMutation(eventId);

  if (requestsQuery.isLoading) {
    return <LoadingRows count={2} />;
  }

  if (requestsQuery.isError) {
    return <ErrorState retry={() => void requestsQuery.refetch()} />;
  }

  const requests = requestsQuery.data ?? [];

  if (!requests.length) {
    return (
      <EmptyState
        title="No join requests yet"
        text="When people request to join your event, you can review and accept or reject them here."
      />
    );
  }

  const isMutating = acceptMutation.isPending || rejectMutation.isPending;

  return (
    <div className="creator-requests-list">
      {requests.map((req) => {
        const displayName =
          `${req.firstName ?? ""} ${req.lastName ?? ""}`.trim() ||
          req.userName ||
          "Member";
        const statusLower = req.status.toLowerCase();

        return (
          <div key={String(req.id)} className="creator-request-card">
            <div className="creator-request-user">
              <Avatar
                person={{
                  id: req.userId,
                  name: displayName,
                  profileImageUrl: req.profileImageUrl,
                }}
                size="sm"
              />
              <div className="creator-request-meta">
                <Link href={`/profile/${encodeURIComponent(req.userName)}`}>
                  {displayName} (@{req.userName})
                </Link>
                {req.message && (
                  <p className="creator-request-message">{req.message}</p>
                )}
                {req.createdAt && (
                  <span className="subtle" style={{ fontSize: "0.75rem" }}>
                    Requested {new Date(req.createdAt).toLocaleDateString()}
                  </span>
                )}
              </div>
            </div>

            <div className="creator-request-actions">
              <span className={`event-participation-badge ${statusLower}`}>
                <Inbox size={12} />
                {req.status === "PENDING"
                  ? "Pending"
                  : req.status === "ACCEPTED"
                    ? "Accepted"
                    : "Rejected"}
              </span>

              {req.status === "PENDING" && (
                <>
                  <button
                    type="button"
                    className="button button-dark request-btn-accept"
                    disabled={isMutating}
                    onClick={() => acceptMutation.mutate(req.id)}
                  >
                    {acceptMutation.isPending ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Check size={14} />
                    )}
                    Accept
                  </button>
                  <button
                    type="button"
                    className="button button-light request-btn-reject"
                    disabled={isMutating}
                    onClick={() => rejectMutation.mutate(req.id)}
                  >
                    {rejectMutation.isPending ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <X size={14} />
                    )}
                    Reject
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
