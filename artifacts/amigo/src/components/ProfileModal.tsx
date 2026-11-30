import { useState } from "react";
import {
  X,
  MapPin,
  ShieldCheck,
  Sparkles,
  Send,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { usePublicProfile, useSendConnectionRequest } from "../hooks/use-connections";
import { Avatar } from "./amigo-ui";

/**
 * Full-screen-ish modal that shows a user's public profile
 * and lets the authenticated user send a connection request.
 */
export function ProfileModal({
  userId,
  eventId,
  onClose,
  onRequestSent,
  alreadySent = false,
}: {
  userId: string;
  eventId: string;
  onClose: () => void;
  onRequestSent?: () => void;
  alreadySent?: boolean;
}) {
  const { data: profile, isLoading, isError } = usePublicProfile(userId);
  const sendRequest = useSendConnectionRequest(eventId);
  const [sent, setSent] = useState(alreadySent);

  const handleSend = () => {
    sendRequest.mutate(userId, {
      onSuccess: () => {
        setSent(true);
        onRequestSent?.();
      },
    });
  };

  return (
    <div className="profile-modal-overlay" onClick={onClose}>
      <div
        className="profile-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={profile?.userName ?? "User profile"}
      >
        {/* Close button */}
        <button
          type="button"
          className="profile-modal-close"
          onClick={onClose}
          aria-label="Close profile"
        >
          <X size={20} />
        </button>

        {isLoading && (
          <div className="profile-modal-loading">
            <Loader2 size={28} className="animate-spin" />
            <span>Loading profile…</span>
          </div>
        )}

        {isError && (
          <div className="profile-modal-loading">
            <span>Could not load profile.</span>
          </div>
        )}

        {profile && (
          <>
            {/* Hero */}
            <div className="profile-modal-hero">
              <Avatar
                person={{
                  id: profile.id,
                  name: `${profile.firstName} ${profile.lastName}`.trim() || profile.userName,
                  profileImageUrl: profile.profileImageUrl,
                }}
                size="lg"
              />

              <h2 className="profile-modal-name">
                {`${profile.firstName} ${profile.lastName}`.trim() || profile.userName}
              </h2>

              {profile.city && (
                <p className="profile-modal-location">
                  <MapPin size={14} />
                  {profile.city}
                </p>
              )}
            </div>

            {/* Bio */}
            {profile.bio && (
              <div className="profile-modal-section">
                <h3>About</h3>
                <p>{profile.bio}</p>
              </div>
            )}

            {/* Interests */}
            {profile.interests?.length > 0 && (
              <div className="profile-modal-section">
                <h3>
                  <Sparkles size={15} /> Interests
                </h3>
                <div className="tag-row">
                  {profile.interests.map((interest) => (
                    <span className="tag" key={interest}>
                      {interest}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Verification badges */}
            <div className="profile-modal-section">
              <h3>
                <ShieldCheck size={15} /> Verification
              </h3>
              <div className="profile-modal-badges">
                <span className={profile.emailVerified ? "badge-verified" : "badge-unverified"}>
                  Email {profile.emailVerified ? "verified" : "not verified"}
                </span>
                <span className={profile.faceVerified ? "badge-verified" : "badge-unverified"}>
                  Face {profile.faceVerified ? "verified" : "not verified"}
                </span>
              </div>
            </div>

            {/* Send request button */}
            <div className="profile-modal-actions">
              {sent ? (
                <button type="button" className="button button-light" disabled>
                  <CheckCircle2 size={16} />
                  Request Sent
                </button>
              ) : (
                <button
                  type="button"
                  className="button button-dark"
                  disabled={sendRequest.isPending}
                  onClick={handleSend}
                >
                  {sendRequest.isPending ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Sending…
                    </>
                  ) : (
                    <>
                      <Send size={16} />
                      Send Connection Request
                    </>
                  )}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
