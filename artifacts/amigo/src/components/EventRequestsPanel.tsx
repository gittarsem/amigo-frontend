import { useState } from "react";
import {
  Check,
  X as XIcon,
  Loader2,
  MessageCircle,
  Inbox,
  Send,
} from "lucide-react";
import {
  useEventRequests,
  useRespondToConnectionRequest,
} from "../hooks/use-connections";
import { useAuth } from "../auth/AuthProvider";
import { Avatar } from "./amigo-ui";
import { ProfileModal } from "./ProfileModal";
import { useLocation } from "wouter";

/**
 * Panel showing incoming and outgoing connection requests for an event.
 * Incoming requests can be accepted/rejected.
 * On accept a chat link is surfaced so the two users can message each other.
 */
export function EventRequestsPanel({ eventId }: { eventId: string }) {
  const { user } = useAuth();
  const { data, isLoading, isError, refetch } = useEventRequests(eventId);
  const respond = useRespondToConnectionRequest(eventId);
  const [, navigate] = useLocation();

  const [viewProfileUserId, setViewProfileUserId] = useState<string | null>(null);
  const [acceptedChatIds, setAcceptedChatIds] = useState<Record<string, string>>({});

  const handleAccept = (requestId: string) => {
    respond.mutate(
      { requestId, status: "ACCEPTED" },
      {
        onSuccess: (result) => {
          if (result && typeof result === "object" && "chatId" in result) {
            setAcceptedChatIds((prev) => ({
              ...prev,
              [requestId]: (result as { chatId: string }).chatId,
            }));
          }
          void refetch();
        },
      },
    );
  };

  const handleReject = (requestId: string) => {
    respond.mutate(
      { requestId, status: "REJECTED" },
      { onSuccess: () => void refetch() },
    );
  };

  if (isLoading) {
    return (
      <div className="requests-panel-loading">
        <Loader2 size={22} className="animate-spin" />
        <span>Loading requests…</span>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="requests-panel-empty">
        <span>Could not load requests.</span>
        <button type="button" className="button button-light" onClick={() => void refetch()}>
          Retry
        </button>
      </div>
    );
  }

  const incoming = data?.incoming ?? [];
  const outgoing = data?.outgoing ?? [];
  const isEmpty = incoming.length === 0 && outgoing.length === 0;

  return (
    <>
      <div className="requests-panel">
        {isEmpty && (
          <div className="requests-panel-empty">
            <Inbox size={28} />
            <span>No connection requests yet for this event.</span>
          </div>
        )}

        {/* ---- Incoming ---- */}
        {incoming.length > 0 && (
          <div className="requests-section">
            <h3 className="requests-section-title">
              <Inbox size={16} />
              Incoming Requests ({incoming.length})
            </h3>

            {incoming.map((req) => (
              <div key={req.id} className="request-row">
                <button
                  type="button"
                  className="request-row-profile"
                  onClick={() => setViewProfileUserId(req.fromUserId)}
                >
                  <Avatar
                    person={{
                      id: req.fromUserId,
                      name: req.fromUserName,
                      avatarUrl: req.fromUserAvatar,
                    }}
                    size="sm"
                  />
                  <div className="request-row-copy">
                    <strong>{req.fromUserName}</strong>
                    <span className="subtle">wants to connect</span>
                  </div>
                </button>

                <div className="request-row-actions">
                  {req.status === "PENDING" && (
                    <>
                      <button
                        type="button"
                        className="button button-dark request-btn-accept"
                        disabled={respond.isPending}
                        onClick={() => handleAccept(req.id)}
                      >
                        <Check size={16} /> Accept
                      </button>
                      <button
                        type="button"
                        className="button button-light request-btn-reject"
                        disabled={respond.isPending}
                        onClick={() => handleReject(req.id)}
                      >
                        <XIcon size={16} /> Decline
                      </button>
                    </>
                  )}

                  {req.status === "ACCEPTED" && (
                    <button
                      type="button"
                      className="button button-dark"
                      onClick={() => {
                        const chatId = acceptedChatIds[req.id];
                        if (chatId) navigate(`/messages`);
                        else navigate(`/messages`);
                      }}
                    >
                      <MessageCircle size={16} /> Chat
                    </button>
                  )}

                  {req.status === "REJECTED" && (
                    <span className="request-status-label rejected">Declined</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ---- Outgoing ---- */}
        {outgoing.length > 0 && (
          <div className="requests-section">
            <h3 className="requests-section-title">
              <Send size={16} />
              Sent Requests ({outgoing.length})
            </h3>

            {outgoing.map((req) => (
              <div key={req.id} className="request-row">
                <button
                  type="button"
                  className="request-row-profile"
                  onClick={() => setViewProfileUserId(req.toUserId)}
                >
                  <Avatar
                    person={{
                      id: req.toUserId,
                      name: req.toUserName,
                      avatarUrl: req.toUserAvatar,
                    }}
                    size="sm"
                  />
                  <div className="request-row-copy">
                    <strong>{req.toUserName}</strong>
                    <span className={`request-status-label ${req.status.toLowerCase()}`}>
                      {req.status === "PENDING"
                        ? "Pending"
                        : req.status === "ACCEPTED"
                          ? "Accepted"
                          : "Declined"}
                    </span>
                  </div>
                </button>

                {req.status === "ACCEPTED" && (
                  <div className="request-row-actions">
                    <button
                      type="button"
                      className="button button-dark"
                      onClick={() => navigate(`/messages`)}
                    >
                      <MessageCircle size={16} /> Chat
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {viewProfileUserId && (
        <ProfileModal
          userId={viewProfileUserId}
          eventId={eventId}
          onClose={() => setViewProfileUserId(null)}
          alreadySent={outgoing.some(
            (req) => req.toUserId === viewProfileUserId && req.status !== "REJECTED",
          )}
        />
      )}
    </>
  );
}
