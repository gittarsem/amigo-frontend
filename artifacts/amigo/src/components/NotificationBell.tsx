import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useLocation } from "wouter";
import { Bell, CheckCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import {
  getGetBuddiesQueryKey,
  getListNotificationsQueryKey,
  updateNotification,
  useGetBuddies,
  useListNotifications,
  useUpdateNotification,
} from "@workspace/api-client-react";

import { useAuth } from "../auth/AuthProvider";
import {
  formatApiErrorMessage,
  formatNotificationTime,
  getNotificationHref,
  normalizeBuddiesFeed,
  normalizeNotificationList,
  type EnrichedNotification,
} from "../lib/notifications";
import { Avatar } from "./amigo-ui";

export function NotificationBell() {
  const { user, isAuthenticated } = useAuth();
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const seenIdsRef = useRef<Set<string> | null>(null);

  const isAdminViewer = user?.role === "ADMIN";

  const notificationsQuery = useListNotifications({
    query: {
      queryKey: getListNotificationsQueryKey(),
      enabled: isAuthenticated,
      refetchInterval: 30_000,
    },
  });

  const buddiesQuery = useGetBuddies({
    query: {
      queryKey: getGetBuddiesQueryKey(),
      enabled: isAuthenticated && !isAdminViewer,
      refetchInterval: 30_000,
    },
  });

  const updateMutation = useUpdateNotification();

  useEffect(() => {
    const list = normalizeNotificationList(notificationsQuery.data);
    if (!notificationsQuery.isFetched) return;
    if (seenIdsRef.current === null) {
      seenIdsRef.current = new Set(list.map((n) => n.id));
      return;
    }
    const newlyArrived = list.filter(
      (n) => !n.isRead && !seenIdsRef.current!.has(n.id),
    );
    for (const n of list) {
      seenIdsRef.current.add(n.id);
    }
    if (newlyArrived.length > 0) {
      const latest = newlyArrived[0];
      const raw = latest as unknown as Record<string, unknown>;
      const nType = String(latest.type ?? "").toUpperCase();
      const actorId = String(latest.personId ?? raw.actorId ?? "");
      const inChatWithSender =
        (nType === "NEW_MESSAGE" || nType === "MESSAGE") &&
        window.location.pathname.startsWith("/my-amigos") &&
        actorId !== "" &&
        new URLSearchParams(window.location.search).get("personId") === actorId;

      if (!inChatWithSender) {
        toast(latest.message || "New notification", {
          duration: 3000,
          action: {
            label: "View",
            onClick: () => navigate("/notifications"),
          },
        });
      }
    }
  }, [notificationsQuery.data, notificationsQuery.isFetched, navigate]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  if (!isAuthenticated) {
    return null;
  }

  const notifications = normalizeNotificationList(notificationsQuery.data);
  const unreadNotifications = notifications.filter((n) => !n.isRead);
  const buddiesFeed = normalizeBuddiesFeed(buddiesQuery.data);
  const incomingRequests = isAdminViewer ? [] : buddiesFeed.requests;
  const totalUnreadCount = unreadNotifications.length + incomingRequests.length;

  const handleNotificationClick = (n: EnrichedNotification) => {
    if (!n.isRead) {
      updateMutation.mutate(
        { notificationId: n.id, data: { isRead: true } },
        {
          onSuccess: () =>
            void qc.invalidateQueries({
              queryKey: getListNotificationsQueryKey(),
            }),
        },
      );
    }
    const href = getNotificationHref(n);
    setOpen(false);
    if (href) {
      navigate(href);
    } else {
      navigate("/notifications");
    }
  };

  const handleMarkAllRead = async () => {
    if (!unreadNotifications.length || markingAll) return;
    setMarkingAll(true);
    try {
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

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        className="icon-button relative"
        aria-label={`Notifications${totalUnreadCount > 0 ? ` (${totalUnreadCount} unread)` : ""}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((prev) => !prev)}
      >
        <Bell size={18} />
        {totalUnreadCount > 0 && (
          <span
            style={{
              position: "absolute",
              top: -4,
              right: -4,
              minWidth: 18,
              height: 18,
              padding: "0 5px",
              borderRadius: 999,
              background: "#181715",
              color: "#fff",
              fontSize: 11,
              fontWeight: 700,
              display: "inline-grid",
              placeItems: "center",
              lineHeight: 1,
            }}
          >
            {totalUnreadCount > 99 ? "99+" : totalUnreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 top-full z-50 mt-2 w-[min(380px,calc(100vw-24px))] overflow-hidden rounded-2xl border border-[#e7dfd6] bg-white shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-[#ece6de] px-4 py-3">
            <div>
              <strong style={{ fontSize: 15 }}>Notifications</strong>
              {totalUnreadCount > 0 && (
                <span className="subtle ml-2" style={{ fontSize: 12 }}>
                  {totalUnreadCount} unread
                </span>
              )}
            </div>
            {unreadNotifications.length > 0 && (
              <button
                type="button"
                className="text-link inline-flex items-center gap-1"
                style={{ fontSize: 12 }}
                disabled={markingAll}
                onClick={() => void handleMarkAllRead()}
              >
                <CheckCheck size={14} />
                {markingAll ? "Marking…" : "Mark all read"}
              </button>
            )}
          </div>

          <div className="max-h-[380px] overflow-y-auto divide-y divide-[#f2ede6]">
            {incomingRequests.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  navigate("/notifications?tab=buddy-requests");
                }}
                className="flex w-full items-center gap-3 bg-[#fbfaf7] px-4 py-3 text-left transition hover:bg-[#f4efe7]"
              >
                <span
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: "50%",
                    background: "#181715",
                    color: "#fff",
                    display: "grid",
                    placeItems: "center",
                    flexShrink: 0,
                  }}
                >
                  <UserPlus size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <strong style={{ display: "block", fontSize: 13 }}>
                    {incomingRequests.length} pending buddy{" "}
                    {incomingRequests.length === 1 ? "request" : "requests"}
                  </strong>
                  <span className="subtle" style={{ fontSize: 12 }}>
                    Review and accept or reject in Requests Center
                  </span>
                </div>
              </button>
            )}

            {notificationsQuery.isLoading ? (
              <div className="p-4 text-center text-sm text-[#706a62]">
                Loading notifications…
              </div>
            ) : notificationsQuery.isError ? (
              <div className="p-4 text-center">
                <p
                  role="alert"
                  style={{ margin: 0, fontSize: 13, color: "#9f1f1f" }}
                >
                  {formatApiErrorMessage(
                    notificationsQuery.error,
                    "Unable to load notifications.",
                  )}
                </p>
                <button
                  type="button"
                  className="button button-light mt-2"
                  style={{ fontSize: 12, padding: "6px 12px" }}
                  onClick={() => void notificationsQuery.refetch()}
                >
                  Retry
                </button>
              </div>
            ) : notifications.length ? (
              notifications.slice(0, 8).map((n) => (
                <button
                  type="button"
                  key={n.id}
                  onClick={() => handleNotificationClick(n)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-[#faf8f4] ${
                    n.isRead ? "bg-white" : "bg-[#fbf8f3]"
                  }`}
                >
                  {n.actorName || n.actorAvatarUrl || n.personId ? (
                    <Avatar
                      person={{
                        id: n.personId ?? n.id,
                        name: n.actorName ?? "Amigo",
                        profileImageUrl: n.actorAvatarUrl,
                      }}
                      size="sm"
                    />
                  ) : (
                    <span
                      className="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full"
                      style={{
                        background: n.isRead ? "#d6cfc7" : "#181715",
                      }}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p
                      style={{
                        margin: 0,
                        fontSize: 13,
                        fontWeight: n.isRead ? 400 : 600,
                        color: "#1f1b1b",
                      }}
                    >
                      {n.message}
                    </p>
                    <small className="subtle" style={{ fontSize: 11 }}>
                      {formatNotificationTime(n.createdAt)}
                    </small>
                  </div>
                </button>
              ))
            ) : incomingRequests.length === 0 ? (
              <div className="p-6 text-center">
                <p className="subtle" style={{ margin: 0, fontSize: 13 }}>
                  You&apos;re all caught up.
                </p>
              </div>
            ) : null}
          </div>

          <div className="border-t border-[#ece6de] bg-[#fbfaf8] px-4 py-2.5 text-center">
            <Link
              href="/notifications"
              className="text-link"
              style={{ fontSize: 13, fontWeight: 600 }}
              onClick={() => setOpen(false)}
            >
              Open Notifications &amp; Requests Center →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
