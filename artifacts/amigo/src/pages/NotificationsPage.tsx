import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import api from "../api/axios";
import { connectionApi } from "../api/connectionApi";
import {
  Bell,
  CalendarDays,
  Check,
  CheckCheck,
  MessageCircle,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import {
  getGetBuddiesQueryKey,
  getListConversationsQueryKey,
  getListNotificationsQueryKey,
  updateNotification,
  useGetBuddies,
  useListNotifications,
  useRespondToConnection,
  useUpdateNotification,
} from "@workspace/api-client-react";

import { useAuth } from "../auth/AuthProvider";
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  LoadingRows,
  PageTitle,
  PersonCard,
} from "../components/amigo-ui";
import {
  classifyNotification,
  formatApiErrorMessage,
  formatNotificationTime,
  getNotificationHref,
  normalizeBuddiesFeed,
  normalizeNotificationList,
  type EnrichedNotification,
} from "../lib/notifications";

type NotificationsTab =
  | "all"
  | "buddy-requests"
  | "events"
  | "messages"
  | "system";

export default function NotificationsPage() {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const isAdminViewer = user?.role === "ADMIN";

  const initialTabParam = new URLSearchParams(window.location.search).get("tab");
  const initialTab: NotificationsTab =
    initialTabParam === "buddy-requests" ||
    initialTabParam === "events" ||
    initialTabParam === "messages" ||
    initialTabParam === "system"
      ? initialTabParam
      : "all";

  const [activeTab, setActiveTab] = useState<NotificationsTab>(initialTab);
  const [markingAll, setMarkingAll] = useState(false);
  const [showRequestsView, setShowRequestsView] = useState(false);

  const notificationsQuery = useListNotifications({
    query: {
      queryKey: getListNotificationsQueryKey(),
      refetchInterval: 30_000,
    },
  });
  const updateNotificationMutation = useUpdateNotification();

  const buddiesQuery = useGetBuddies({
    query: {
      queryKey: getGetBuddiesQueryKey(),
      enabled: !isAdminViewer,
      refetchInterval: 30_000,
    },
  });
  const receivedRequestsQuery = useQuery({
    queryKey: ["buddy-requests-received"],
    enabled: !isAdminViewer,
    refetchInterval: 30_000,
    queryFn: async () => {
      const res = await connectionApi.getReceivedRequests();
      return Array.isArray(res) ? res : [];
    },
  });
  const sentRequestsQuery = useQuery({
    queryKey: ["buddy-requests-sent"],
    enabled: !isAdminViewer,
    refetchInterval: 30_000,
    queryFn: async () => {
      const res = await connectionApi.getSentRequests();
      return Array.isArray(res) ? res : [];
    },
  });
  const respondMutation = useRespondToConnection();

  const notifications = useMemo(
    () => normalizeNotificationList(notificationsQuery.data),
    [notificationsQuery.data],
  );

  const buddiesFeed = useMemo(
    () => normalizeBuddiesFeed(buddiesQuery.data),
    [buddiesQuery.data],
  );
  const incomingRequests = useMemo(() => {
    if (isAdminViewer) return [];
    const raw = (receivedRequestsQuery.data ?? []).filter((r) => {
      const s = String(r.status ?? "").trim().toUpperCase();
      return !s || s === "PENDING";
    });
    if (raw.length > 0) {
      return raw.map((r) => {
        const sender = (r.sender as Record<string, unknown> | undefined) ?? {};
        const pid = String(r.senderId ?? sender.id ?? r.personId ?? r.userId ?? r.id ?? "");
        const firstName = String(sender.firstName ?? r.senderName ?? r.firstName ?? "").trim();
        const lastName = String(sender.lastName ?? r.lastName ?? "").trim();
        const name = `${firstName} ${lastName}`.trim() || String(r.senderUserName ?? sender.userName ?? "Amigo");
        const avatarUrl = String(sender.profileImageUrl ?? r.senderAvatarUrl ?? r.avatarUrl ?? "");
        return {
          id: pid,
          requestId: String(r.id ?? r.requestId ?? ""),
          name,
          firstName,
          lastName,
          userName: String(sender.userName ?? r.senderUserName ?? ""),
          profileImageUrl: avatarUrl,
          avatarUrl,
          location: String(sender.city ?? sender.location ?? ""),
          distance: "",
          bio: String(sender.bio ?? r.message ?? ""),
          match: 0,
          interests: Array.isArray(sender.interests) ? (sender.interests as string[]) : [],
        };
      });
    }
    return buddiesFeed.requests;
  }, [isAdminViewer, receivedRequestsQuery.data, buddiesFeed.requests]);

  const outgoingRequests = useMemo(() => {
    if (isAdminViewer) return [];
    const raw = (sentRequestsQuery.data ?? []).filter((r) => {
      const s = String(r.status ?? "").trim().toUpperCase();
      return !s || s === "PENDING";
    });
    if (raw.length > 0) {
      return raw.map((r) => {
        const receiver = (r.receiver as Record<string, unknown> | undefined) ?? {};
        const pid = String(r.receiverId ?? receiver.id ?? r.personId ?? r.userId ?? r.id ?? "");
        const firstName = String(receiver.firstName ?? r.receiverName ?? r.firstName ?? "").trim();
        const lastName = String(receiver.lastName ?? r.lastName ?? "").trim();
        const name = `${firstName} ${lastName}`.trim() || String(r.receiverUserName ?? receiver.userName ?? "Amigo");
        const avatarUrl = String(receiver.profileImageUrl ?? r.receiverAvatarUrl ?? r.avatarUrl ?? "");
        return {
          id: pid,
          requestId: String(r.id ?? r.requestId ?? ""),
          name,
          firstName,
          lastName,
          userName: String(receiver.userName ?? r.receiverUserName ?? ""),
          profileImageUrl: avatarUrl,
          avatarUrl,
          location: String(receiver.city ?? receiver.location ?? ""),
          distance: "",
          bio: String(receiver.bio ?? ""),
          match: 0,
          interests: Array.isArray(receiver.interests) ? (receiver.interests as string[]) : [],
        };
      });
    }
    return buddiesFeed.outgoingRequests;
  }, [isAdminViewer, sentRequestsQuery.data, buddiesFeed.outgoingRequests]);

  const counts = useMemo(() => {
    let buddy = 0;
    let events = 0;
    let messages = 0;
    let system = 0;
    let unread = 0;

    for (const n of notifications) {
      if (!n.isRead) unread += 1;
      const bucket = classifyNotification(n);
      if (bucket === "buddy") buddy += 1;
      else if (bucket === "events") events += 1;
      else if (bucket === "messages") messages += 1;
      else system += 1;
    }

    return {
      all: notifications.length + incomingRequests.length,
      buddy: buddy + incomingRequests.length,
      events,
      messages,
      system,
      unread: unread + incomingRequests.length,
    };
  }, [notifications, incomingRequests.length]);

  const filteredNotifications = useMemo(() => {
    if (activeTab === "all") return notifications;
    return notifications.filter((n) => {
      const bucket = classifyNotification(n);
      if (activeTab === "buddy-requests") return bucket === "buddy";
      if (activeTab === "events") return bucket === "events";
      if (activeTab === "messages") return bucket === "messages";
      return bucket === "system";
    });
  }, [notifications, activeTab]);

  const unreadNotifications = notifications.filter((n) => !n.isRead);

  const handleMarkRead = async (id: string) => {
    try {
      await api.patch(`/api/notifications/${id}/read`);
      void qc.invalidateQueries({ queryKey: getListNotificationsQueryKey() });
    } catch {
      // Fallback to generated mutation if needed
      updateNotificationMutation.mutate(
        { notificationId: id, data: { isRead: true } },
        {
          onSuccess: () =>
            void qc.invalidateQueries({
              queryKey: getListNotificationsQueryKey(),
            }),
        },
      );
    }
  };

  const handleMarkAllRead = async () => {
    if (!unreadNotifications.length || markingAll) return;
    setMarkingAll(true);
    try {
      await api.patch("/api/notifications/read-all");
      await qc.invalidateQueries({ queryKey: getListNotificationsQueryKey() });
    } catch {
      await Promise.allSettled(
        unreadNotifications.map((n) =>
          updateNotification(n.id, { isRead: true }),
        ),
      );
      await qc.invalidateQueries({ queryKey: getListNotificationsQueryKey() });
    } finally {
      setMarkingAll(false);
    }
  };

  const handleOpenNotification = (n: EnrichedNotification) => {
    if (!n.isRead) {
      void handleMarkRead(n.id);
    }
    const raw = n as unknown as Record<string, unknown>;
    const actorUserName = typeof raw.actorUserName === "string" ? raw.actorUserName : "";
    const actorId = n.personId ?? (typeof raw.actorId === "string" || typeof raw.actorId === "number" ? String(raw.actorId) : "");
    if (actorUserName || actorId) {
      navigate(`/profile/${encodeURIComponent(actorUserName || actorId)}`);
      return;
    }
    const href = getNotificationHref(n);
    if (href) {
      navigate(href);
    }
  };

  const handleRespondBuddy = async (
    personId: string,
    action: "accept" | "ignore",
  ) => {
    const matched = incomingRequests.find((r) => String(r.id) === String(personId)) as
      | { requestId?: string }
      | undefined;
    try {
      if (matched?.requestId) {
        if (action === "accept") {
          await connectionApi.acceptBuddyRequest(matched.requestId);
        } else {
          await connectionApi.rejectBuddyRequest(matched.requestId);
        }
      } else {
        await respondMutation.mutateAsync({ personId, data: { action } });
      }
      void qc.invalidateQueries({ queryKey: getGetBuddiesQueryKey() });
      void qc.invalidateQueries({ queryKey: ["buddy-requests-received"] });
      void qc.invalidateQueries({ queryKey: ["buddy-requests-sent"] });
      void qc.invalidateQueries({ queryKey: getListNotificationsQueryKey() });
      void qc.invalidateQueries({ queryKey: getListConversationsQueryKey() });
    } catch {
      // handled by mutation/toast if needed
    }
  };

  const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const thisWeekNotifications = notifications.filter((n) => {
    const t = n.createdAt ? new Date(n.createdAt).getTime() : 0;
    return t >= oneWeekAgo;
  });
  const earlierNotifications = notifications.filter((n) => {
    const t = n.createdAt ? new Date(n.createdAt).getTime() : 0;
    return t < oneWeekAgo;
  });

  return (
    <main className="page-shell content-page">
      <div style={{ maxWidth: 680, width: "100%", margin: "0 auto" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            marginBottom: 20,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {showRequestsView && (
              <button
                type="button"
                className="button button-light"
                style={{ padding: "6px 10px", fontSize: 13 }}
                onClick={() => setShowRequestsView(false)}
              >
                ← Back
              </button>
            )}
            <h1 className="display" style={{ margin: 0, fontSize: "clamp(1.6rem, 3vw, 2rem)" }}>
              {showRequestsView ? "Connection requests" : "Notifications"}
            </h1>
          </div>
          {!showRequestsView && unreadNotifications.length > 0 && (
            <button
              type="button"
              className="button button-light"
              style={{ fontSize: 13, padding: "8px 14px" }}
              disabled={markingAll}
              onClick={handleMarkAllRead}
            >
              <CheckCheck size={15} />
              {markingAll ? "Marking..." : "Mark all as read"}
            </button>
          )}
        </div>

        {notificationsQuery.isLoading ? (
          <LoadingRows count={4} />
        ) : notificationsQuery.isError ? (
          <ErrorState retry={() => void notificationsQuery.refetch()} />
        ) : showRequestsView ? (
          <div
            className="clan-card"
            style={{
              borderRadius: 20,
              overflow: "hidden",
              border: "1px solid #ece6de",
              background: "#fff",
            }}
          >
            {incomingRequests.length > 0 ? (
              incomingRequests.map((person, idx) => {
                const personUserName = (person as { userName?: string }).userName;
                const profileHref = `/profile/${encodeURIComponent(personUserName || String(person.id))}`;
                return (
                  <div
                    key={person.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                      padding: "14px 18px",
                      borderTop: idx > 0 ? "1px solid #f4efe8" : "none",
                    }}
                  >
                    <Link
                      href={profileHref}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        minWidth: 0,
                        flex: 1,
                        textDecoration: "none",
                        color: "inherit",
                      }}
                    >
                      <Avatar person={person} size="sm" />
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: 600,
                            fontSize: 14,
                            color: "#1a1816",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {person.name}
                        </div>
                        {personUserName && (
                          <div style={{ fontSize: 12, color: "#8b7f75" }}>
                            @{personUserName}
                          </div>
                        )}
                      </div>
                    </Link>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                      <button
                        type="button"
                        className="button button-dark"
                        style={{ padding: "6px 14px", fontSize: 13 }}
                        disabled={respondMutation.isPending}
                        onClick={() => void handleRespondBuddy(String(person.id), "accept")}
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        className="button button-light"
                        style={{ padding: "6px 12px", fontSize: 13 }}
                        disabled={respondMutation.isPending}
                        onClick={() => void handleRespondBuddy(String(person.id), "ignore")}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div style={{ padding: "48px 24px", textAlign: "center", color: "#8b7f75" }}>
                <p style={{ margin: 0, fontSize: 14 }}>No pending connection requests.</p>
              </div>
            )}
          </div>
        ) : (
          <div
            className="clan-card"
            style={{
              borderRadius: 20,
              overflow: "hidden",
              border: "1px solid #ece6de",
              background: "#fff",
            }}
          >
            {/* Instagram-style Connection Requests Summary Row */}
            {incomingRequests.length > 0 && (
              <button
                type="button"
                onClick={() => setShowRequestsView(true)}
                style={{
                  display: "flex",
                  width: "100%",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: "14px 18px",
                  border: "none",
                  borderBottom: notifications.length > 0 ? "1px solid #ece6de" : "none",
                  background: "#fff",
                  cursor: "pointer",
                  textAlign: "left",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                  <Avatar person={incomingRequests[0]} size="sm" />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14, color: "#1a1816" }}>
                      Connection requests
                    </div>
                    <div
                      style={{
                        fontSize: 13,
                        color: "#7a7067",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {incomingRequests[0].name}
                      {incomingRequests.length > 1
                        ? ` + ${incomingRequests.length - 1} ${incomingRequests.length - 1 === 1 ? "other" : "others"}`
                        : ""}
                    </div>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: "#ff6545",
                    }}
                  />
                  <span style={{ color: "#8b7f75", fontSize: 18, lineHeight: 1 }}>›</span>
                </div>
              </button>
            )}

            {/* Time-Grouped Notifications */}
            {notifications.length > 0 ? (
              <div>
                {[
                  { label: "This week", items: thisWeekNotifications },
                  { label: "Earlier", items: earlierNotifications },
                ]
                  .filter((group) => group.items.length > 0)
                  .map((group, gIdx) => (
                    <div key={group.label}>
                      <div
                        style={{
                          padding: "14px 18px 6px",
                          fontSize: 13,
                          fontWeight: 700,
                          color: "#1a1816",
                          borderTop: gIdx > 0 ? "1px solid #ece6de" : "none",
                        }}
                      >
                        {group.label}
                      </div>
                      {group.items.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleOpenNotification(n)}
                          style={{
                            display: "flex",
                            width: "100%",
                            alignItems: "center",
                            gap: 12,
                            padding: "12px 18px",
                            textAlign: "left",
                            border: "none",
                            background: n.isRead ? "#fff" : "#fbf8f3",
                            cursor: "pointer",
                          }}
                        >
                          <Avatar
                            person={{
                              id: n.personId ?? n.id,
                              name: n.actorName ?? "Amigo",
                              profileImageUrl: n.actorAvatarUrl,
                            }}
                            size="sm"
                          />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <p
                              style={{
                                margin: 0,
                                fontSize: 14,
                                fontWeight: n.isRead ? 400 : 600,
                                color: "#1a1816",
                                lineHeight: 1.4,
                              }}
                            >
                              {n.message}
                            </p>
                            <small style={{ fontSize: 12, color: "#8b7f75" }}>
                              {formatNotificationTime(n.createdAt)}
                            </small>
                          </div>
                          {!n.isRead && (
                            <span
                              aria-label="Unread"
                              style={{
                                width: 8,
                                height: 8,
                                borderRadius: "50%",
                                background: "#ff6545",
                                flexShrink: 0,
                              }}
                            />
                          )}
                        </button>
                      ))}
                    </div>
                  ))}
              </div>
            ) : incomingRequests.length === 0 ? (
              <div style={{ padding: "48px 24px", textAlign: "center", color: "#8b7f75" }}>
                <Bell size={28} style={{ opacity: 0.35, marginBottom: 8 }} />
                <p style={{ margin: 0, fontSize: 14 }}>You&apos;re all caught up.</p>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </main>
  );
}
