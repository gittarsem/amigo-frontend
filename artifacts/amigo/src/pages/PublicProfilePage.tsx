import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "wouter";
import {
  ArrowLeft,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  Clock3,
  Image as ImageIcon,
  MapPin,
  MessageCircle,
  Pencil,
  Sparkles,
  UserCheck,
  UserMinus,
  UserPlus,
  X,
} from "lucide-react";
import {
  getGetBuddiesQueryKey,
  getListConversationsQueryKey,
  getListNotificationsQueryKey,
  useCreateConnection,
  useGetBuddies,
  useListPeople,
  useRespondToConnection,
} from "@workspace/api-client-react";
import { toast } from "sonner";

import { connectionApi } from "../api/connectionApi";
import {
  eventApi,
  isApprovedPublicEvent,
  parseEventDate,
  resolveEventSource,
  type EventResponse,
} from "../api/eventApi";
import { memoryApi, type TravelMemory } from "../api/memoryApi";
import { profileApi } from "../api/profileApi";
import { useAuth } from "../auth/AuthProvider";
import { PublicEventCard } from "../components/PublicEventCard";
import {
  Avatar,
  EmptyState,
  ErrorState,
  LoadingRows,
} from "../components/amigo-ui";
import { useCreatedByMeEvents, useMyEvents } from "../hooks/use-events";
import { normalizeBuddiesFeed } from "../lib/notifications";
import type { UserPublicProfile } from "../types/connections";

type FeedItem =
  | { type: "memory"; data: TravelMemory; date: Date }
  | { type: "event"; data: EventResponse; date: Date };

function safeLower(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function formatEnum(value: string) {
  return (value || "")
    .toLowerCase()
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function MemoryLightbox({
  memory,
  isOwner,
  onClose,
  onDelete,
}: {
  memory: TravelMemory;
  isOwner: boolean;
  onClose: () => void;
  onDelete?: (id: string | number) => void;
}) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(0,0,0,0.88)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: "#fff",
          borderRadius: 20,
          overflow: "hidden",
          maxWidth: 720,
          width: "100%",
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ position: "relative", background: "#000", flex: "0 0 auto" }}>
          <img
            src={memory.imageUrl}
            alt={memory.caption ?? "Travel memory"}
            style={{ width: "100%", maxHeight: 480, objectFit: "contain", display: "block" }}
          />
          <button
            type="button"
            onClick={onClose}
            style={{
              position: "absolute",
              top: 12,
              right: 12,
              background: "rgba(0,0,0,0.5)",
              border: "none",
              borderRadius: "50%",
              width: 32,
              height: 32,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "#fff",
            }}
          >
            <X size={18} />
          </button>
        </div>
        <div style={{ padding: "16px 20px 20px" }}>
          {memory.caption && (
            <p style={{ margin: "0 0 8px", fontWeight: 600, fontSize: 15 }}>{memory.caption}</p>
          )}
          {memory.location && (
            <p className="subtle" style={{ margin: "0 0 4px", fontSize: 13 }}>
              <MapPin size={12} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} />
              {memory.location}
            </p>
          )}
          {memory.eventName && (
            <p className="subtle" style={{ margin: 0, fontSize: 13 }}>
              <CalendarDays size={12} style={{ display: "inline", verticalAlign: "-2px", marginRight: 4 }} />
              {memory.eventName}
            </p>
          )}
          {isOwner && onDelete && (
            <button
              type="button"
              className="button button-light"
              style={{ marginTop: 14, color: "#c0392b" }}
              onClick={() => onDelete(memory.id)}
            >
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default function PublicProfilePage() {
  const { username = "" } = useParams<{ username: string }>();
  const decodedParam = (() => {
    try {
      return decodeURIComponent(username || "").trim();
    } catch {
      return (username || "").trim();
    }
  })();

  const { user, isAuthenticated } = useAuth();
  const qc = useQueryClient();
  const isAdminViewer = user?.role === "ADMIN";
  const [sentRequest, setSentRequest] = useState(false);
  const [isSendingRequest, setIsSendingRequest] = useState(false);
  const [isUpdatingRequest, setIsUpdatingRequest] = useState(false);
  const [memoriesCount, setMemoriesCount] = useState(0);
  const [lightboxMemory, setLightboxMemory] = useState<TravelMemory | null>(null);
  const [profilePhotoOpen, setProfilePhotoOpen] = useState(false);
  const [amigosModalOpen, setAmigosModalOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<"posts" | "events" | "hosted">("posts");
  const [eventsSubTab, setEventsSubTab] = useState<"upcoming" | "previous">("upcoming");

  useEffect(() => {
    setSentRequest(false);
    setLightboxMemory(null);
    setProfilePhotoOpen(false);
    setActiveSection("posts");
    setEventsSubTab("upcoming");
  }, [decodedParam]);

  useEffect(() => {
    if (!profilePhotoOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setProfilePhotoOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [profilePhotoOpen]);

  const isLikelySelf = Boolean(
    isAuthenticated &&
      user &&
      (String(user.id) === decodedParam ||
        (Boolean(user.userName) && safeLower(user.userName) === safeLower(decodedParam))),
  );
  const myEventsQuery = useMyEvents(isLikelySelf);
  const myHostedQuery = useCreatedByMeEvents(isLikelySelf);

  const profileQuery = useQuery({
    queryKey: ["public-profile", decodedParam],
    enabled: Boolean(decodedParam),
    retry: false,
    queryFn: () => profileApi.getPublicProfileByUsername(decodedParam),
  });

  const eventsQuery = useQuery({
    queryKey: ["public-profile-events", decodedParam],
    enabled: Boolean(decodedParam),
    queryFn: () => eventApi.getEvents(),
  });

  const memoriesQuery = useQuery({
    queryKey: ["public-profile-memories", decodedParam],
    enabled: Boolean(decodedParam),
    queryFn: () => memoryApi.getUserMemories(decodedParam),
  });

  const peopleQuery = useListPeople();

  const buddiesQuery = useGetBuddies({
    query: {
      queryKey: getGetBuddiesQueryKey(),
      enabled: isAuthenticated && !isAdminViewer,
    },
  });
  const receivedRequestsQuery = useQuery({
    queryKey: ["buddy-requests-received"],
    enabled: isAuthenticated && !isAdminViewer,
    queryFn: async () => {
      const res = await connectionApi.getReceivedRequests();
      return Array.isArray(res) ? res : [];
    },
  });
  const sentRequestsQuery = useQuery({
    queryKey: ["buddy-requests-sent"],
    enabled: isAuthenticated && !isAdminViewer,
    queryFn: async () => {
      const res = await connectionApi.getSentRequests();
      return Array.isArray(res) ? res : [];
    },
  });
  const userConnectionsQuery = useQuery({
    queryKey: ["user-connections", decodedParam],
    enabled: Boolean(decodedParam) && amigosModalOpen,
    queryFn: async () => {
      const res = await connectionApi.getUserConnections(decodedParam);
      return Array.isArray(res) ? res : [];
    },
  });
  const createConnection = useCreateConnection();
  const respondConnection = useRespondToConnection();

  const matchedPerson = useMemo(() => {
    const people = Array.isArray(peopleQuery.data) ? peopleQuery.data : [];
    const targetLower = safeLower(decodedParam);
    if (!targetLower) return undefined;
    return people.find(
      (p) =>
        safeLower(String(p?.id ?? "")) === targetLower ||
        safeLower(p?.name) === targetLower,
    );
  }, [peopleQuery.data, decodedParam]);

  const { hostedEvents, attendedEvents } = useMemo<{
    hostedEvents: EventResponse[];
    attendedEvents: EventResponse[];
  }>(() => {
    const allEvents = Array.isArray(eventsQuery.data) ? eventsQuery.data : [];
    const targetLower = safeLower(decodedParam);
    const profileId = profileQuery.data?.id ?? matchedPerson?.id;

    const hostedMap = new Map<string, EventResponse>();
    const attendedMap = new Map<string, EventResponse>();

    for (const event of allEvents) {
      if (!isApprovedPublicEvent(event)) continue;

      const isAdminEvent = resolveEventSource(event) === "ADMIN";
      const matchesUsername =
        targetLower !== "" && safeLower(event.createdByUserName) === targetLower;
      const matchesCreatorId =
        Boolean(profileId) &&
        event.createdByUserId !== undefined &&
        event.createdByUserId !== null &&
        String(event.createdByUserId) === String(profileId);
      const matchesParamId =
        targetLower !== "" &&
        event.createdByUserId !== undefined &&
        event.createdByUserId !== null &&
        safeLower(String(event.createdByUserId)) === targetLower;

      if (!isAdminEvent && (matchesUsername || matchesCreatorId || matchesParamId)) {
        hostedMap.set(String(event.id), event);
      }

      const participants = Array.isArray(event.participants) ? event.participants : [];
      const isParticipant = participants.some((p) => {
        const status = safeLower((p as unknown as Record<string, unknown>)?.participationStatus);
        if (status === "rejected" || status === "cancelled" || status === "declined") {
          return false;
        }
        const pub = (p as unknown as Record<string, unknown>)?.publicProfile as
          | Record<string, unknown>
          | undefined;
        const pUserName = p?.userName ?? (pub?.userName as string | undefined);
        const pUserId =
          p?.userId ??
          (p as unknown as Record<string, unknown>)?.id ??
          pub?.id;
        return (
          (targetLower !== "" && safeLower(pUserName) === targetLower) ||
          (Boolean(profileId) && pUserId !== undefined && pUserId !== null && String(pUserId) === String(profileId)) ||
          (targetLower !== "" && pUserId !== undefined && pUserId !== null && safeLower(String(pUserId)) === targetLower)
        );
      });
      if (isParticipant) {
        attendedMap.set(String(event.id), event);
      }
    }

    const profileRecord = profileQuery.data as unknown as Record<string, unknown> | undefined;
    if (profileRecord) {
      for (const key of ["upcomingEvents", "pastEvents", "attendedEvents"] as const) {
        const list = profileRecord[key];
        if (Array.isArray(list)) {
          for (const ev of list as EventResponse[]) {
            if (ev && ev.id !== undefined) {
              attendedMap.set(String(ev.id), ev);
            }
          }
        }
      }
      if (Array.isArray(profileRecord.hostedEvents)) {
        for (const ev of profileRecord.hostedEvents as EventResponse[]) {
          if (ev && ev.id !== undefined) {
            hostedMap.set(String(ev.id), ev);
          }
        }
      }
    }

    if (isLikelySelf) {
      for (const ev of myEventsQuery.data ?? []) {
        attendedMap.set(String(ev.id), ev);
      }
      for (const ev of myHostedQuery.data ?? []) {
        hostedMap.set(String(ev.id), ev);
      }
    }

    return {
      hostedEvents: [...hostedMap.values()],
      attendedEvents: [...attendedMap.values()],
    };
  }, [
    eventsQuery.data,
    decodedParam,
    profileQuery.data?.id,
    matchedPerson?.id,
    isLikelySelf,
    myEventsQuery.data,
    myHostedQuery.data,
  ]);

  // Derive fallback public info from /api/people or public events if the
  // public-profile endpoint is unavailable or returns 403/404.
  const displayProfile = useMemo<
    (Partial<UserPublicProfile> & { amigosCount?: number }) | null
  >(() => {
    if (profileQuery.data && typeof profileQuery.data === "object") {
      return profileQuery.data as Partial<UserPublicProfile> & {
        amigosCount?: number;
      };
    }
    if (matchedPerson) {
      return {
        id: String(matchedPerson.id),
        userName: decodedParam,
        firstName: matchedPerson.name ?? "",
        lastName: "",
        bio: matchedPerson.bio ?? "",
        profileImageUrl: matchedPerson.avatarUrl ?? "",
        city: matchedPerson.location ?? "",
        interests: Array.isArray(matchedPerson.interests)
          ? matchedPerson.interests
          : [],
      };
    }
    const sampleCreator = hostedEvents[0]?.creator;
    if (sampleCreator) {
      return {
        id: String(sampleCreator.id ?? hostedEvents[0].createdByUserId ?? decodedParam),
        userName: sampleCreator.userName ?? decodedParam,
        firstName: sampleCreator.firstName ?? "",
        lastName: sampleCreator.lastName ?? "",
        bio: sampleCreator.bio ?? "",
        profileImageUrl: sampleCreator.profileImageUrl ?? "",
      };
    }
    if (hostedEvents.length > 0) {
      return {
        id: String(hostedEvents[0].createdByUserId ?? decodedParam),
        userName: hostedEvents[0].createdByUserName || decodedParam,
      };
    }
    // Check if user appears as a participant in any public event
    for (const ev of eventsQuery.data ?? []) {
      const found = (ev.participants ?? []).find(
        (p) =>
          safeLower(p?.userName) === safeLower(decodedParam) ||
          safeLower(String(p?.userId ?? "")) === safeLower(decodedParam),
      );
      if (found) {
        return {
          id: String(found.userId ?? decodedParam),
          userName: found.userName ?? decodedParam,
          firstName: found.firstName ?? "",
          lastName: found.lastName ?? "",
          bio: found.bio ?? "",
          profileImageUrl: found.profileImageUrl ?? "",
          city: found.city ?? found.location ?? "",
          interests: Array.isArray(found.interests) ? found.interests : [],
        };
      }
    }
    return null;
  }, [
    profileQuery.data,
    matchedPerson,
    hostedEvents,
    eventsQuery.data,
    decodedParam,
  ]);

  const buddiesFeed = useMemo(
    () => normalizeBuddiesFeed(buddiesQuery.data),
    [buddiesQuery.data],
  );

  // Build unified feed: travel memories + hosted events.
// This MUST remain above all conditional returns.
const feedItems = useMemo<FeedItem[]>(() => {
  const items: FeedItem[] = [];

  for (const memory of memoriesQuery.data ?? []) {
    if (memory.imageUrl) {
      items.push({
        type: "memory",
        data: memory,
        date: new Date(0),
      });
    }
  }

  for (const event of hostedEvents) {
    const eventRecord = event as unknown as Record<string, unknown>;

    const coverUrl =
      (eventRecord.coverImageUrl as string | undefined) ??
      (eventRecord.imageUrl as string | undefined) ??
      (eventRecord.image as string | undefined) ??
      "";

    if (coverUrl) {
      items.push({
        type: "event",
        data: event,
        date: parseEventDate(event.startTime) ?? new Date(0),
      });
    }
  }

  items.sort((a, b) => b.date.getTime() - a.date.getTime());

  return items;
}, [memoriesQuery.data, hostedEvents]);

  const targetPersonId = String(displayProfile?.id ?? decodedParam);
  const isSelf = Boolean(
    isAuthenticated &&
      user &&
      (String(user.id) === targetPersonId ||
        (Boolean(user.userName) &&
          safeLower(user.userName) ===
            safeLower(displayProfile?.userName ?? decodedParam))),
  );
  const rawConnections = useMemo(() => {
    if (buddiesFeed.connections.length > 0) return buddiesFeed.connections;
    if (Array.isArray(buddiesQuery.data)) return buddiesQuery.data;
    const dataObj = buddiesQuery.data as unknown as Record<string, unknown> | undefined;
    if (dataObj) {
      for (const k of ["connections", "amigos", "buddies", "friends", "content", "data", "items"]) {
        if (Array.isArray(dataObj[k])) return dataObj[k] as Array<Record<string, unknown>>;
      }
    }
    return [];
  }, [buddiesFeed.connections, buddiesQuery.data]);

  const profileStatusFlags = displayProfile as unknown as Record<string, unknown> | null;
  const isAlreadyAmigo =
    Boolean(profileStatusFlags?.isAmigo) ||
    Boolean(profileStatusFlags?.isConnected) ||
    safeLower(profileStatusFlags?.connectionStatus) === "accepted" ||
    rawConnections.some((c) => {
      const raw = c as unknown as Record<string, unknown>;
      const cid = raw.id ?? raw.userId ?? raw.personId ?? (raw.user as Record<string, unknown> | undefined)?.id;
      const cUserName =
        (typeof raw.userName === "string" ? raw.userName : "") ||
        (typeof (raw.user as Record<string, unknown> | undefined)?.userName === "string"
          ? String((raw.user as Record<string, unknown>).userName)
          : "");
      const cName = typeof raw.name === "string" ? raw.name : "";
      const profileFullName = `${displayProfile?.firstName ?? ""} ${displayProfile?.lastName ?? ""}`.trim();
      return (
        (cid !== undefined && String(cid) === targetPersonId) ||
        (cUserName !== "" &&
          safeLower(cUserName) === safeLower(displayProfile?.userName ?? decodedParam)) ||
        (cName !== "" && profileFullName !== "" && safeLower(cName) === safeLower(profileFullName))
      );
    });
  const incomingRequestRecord = (receivedRequestsQuery.data ?? []).find((r) => {
    const status = safeLower(r.status);
    if (status && status !== "pending") return false;
    const sender = r.sender as Record<string, unknown> | undefined;
    const sid = r.senderId ?? sender?.id ?? r.personId ?? r.userId;
    return sid !== undefined && String(sid) === targetPersonId;
  });
  const outgoingRequestRecord = (sentRequestsQuery.data ?? []).find((r) => {
    const status = safeLower(r.status);
    if (status && status !== "pending") return false;
    const receiver = r.receiver as Record<string, unknown> | undefined;
    const rid = r.receiverId ?? receiver?.id ?? r.personId ?? r.userId;
    return rid !== undefined && String(rid) === targetPersonId;
  });
  const hasIncomingRequest =
    Boolean(incomingRequestRecord) ||
    buddiesFeed.requests.some((r) => String(r.id) === targetPersonId);
  const hasOutgoingRequest =
    sentRequest ||
    Boolean(outgoingRequestRecord) ||
    buddiesFeed.outgoingRequests.some((r) => String(r.id) === targetPersonId);

  useEffect(() => {
    if (
      !isAuthenticated ||
      isAdminViewer ||
      !displayProfile ||
      isSelf ||
      isAlreadyAmigo ||
      hasOutgoingRequest ||
      buddiesQuery.isLoading
    ) {
      return;
    }
    const key = `amigo:profile-pending-buddy:${decodedParam}`;
    const pending = window.sessionStorage.getItem(key);
    if (!pending) return;
    window.sessionStorage.removeItem(key);
    createConnection.mutate(
      {
        data: {
          personId: targetPersonId,
          message: `Hey ${displayProfile.firstName || displayProfile.userName || decodedParam}! Saw your profile on BuddySync — want to connect?`,
        },
      },
      {
        onSuccess: () => {
          setSentRequest(true);
          toast.success("Buddy request sent.");
          void qc.invalidateQueries({ queryKey: getGetBuddiesQueryKey() });
          void qc.invalidateQueries({ queryKey: getListNotificationsQueryKey() });
        },
      },
    );
  }, [
    isAuthenticated,
    isAdminViewer,
    displayProfile,
    isSelf,
    isAlreadyAmigo,
    hasOutgoingRequest,
    buddiesQuery.isLoading,
    decodedParam,
    targetPersonId,
  ]);

  // Sync memories count from query
  useEffect(() => {
    if (Array.isArray(memoriesQuery.data)) {
      setMemoriesCount(memoriesQuery.data.length);
    }
  }, [memoriesQuery.data]);

  const { upcomingAttendedEvents, previousAttendedEvents } = useMemo(() => {
    const now = Date.now();
    const upcoming: EventResponse[] = [];
    const previous: EventResponse[] = [];
    for (const ev of attendedEvents) {
      const time = parseEventDate(ev.startTime)?.getTime();
      if (time !== undefined && time < now - 60 * 60 * 1000) {
        previous.push(ev);
      } else {
        upcoming.push(ev);
      }
    }
    upcoming.sort(
      (a, b) =>
        (parseEventDate(a.startTime)?.getTime() ?? Number.MAX_SAFE_INTEGER) -
        (parseEventDate(b.startTime)?.getTime() ?? Number.MAX_SAFE_INTEGER),
    );
    previous.sort(
      (a, b) =>
        (parseEventDate(b.startTime)?.getTime() ?? 0) -
        (parseEventDate(a.startTime)?.getTime() ?? 0),
    );
    return { upcomingAttendedEvents: upcoming, previousAttendedEvents: previous };
  }, [attendedEvents]);

  const isLoading =
    !displayProfile &&
    (profileQuery.isLoading || (eventsQuery.isLoading && peopleQuery.isLoading));

  if (isLoading) {
    return (
      <main className="page-shell content-page">
        <LoadingRows count={4} />
      </main>
    );
  }

  if (!displayProfile && profileQuery.isError && eventsQuery.isError) {
    return (
      <main className="page-shell content-page narrow-page">
        <Link href="/explore" className="back-link">
          <ArrowLeft size={15} /> Explore
        </Link>
        <ErrorState
          retry={() => {
            void profileQuery.refetch();
            void eventsQuery.refetch();
          }}
        />
      </main>
    );
  }

  if (!displayProfile) {
    return (
      <main className="page-shell content-page narrow-page">
        <Link href="/explore" className="back-link">
          <ArrowLeft size={15} /> Explore
        </Link>
        <EmptyState
          title="Profile not found"
          text="This community member hasn't published a public profile or any public events yet."
          href="/explore"
          cta="Explore events"
        />
      </main>
    );
  }

  const fullName =
    `${displayProfile.firstName ?? ""} ${displayProfile.lastName ?? ""}`.trim() ||
    displayProfile.userName ||
    decodedParam ||
    "Member";
  const interests = Array.isArray(displayProfile.interests)
    ? displayProfile.interests
    : [];
  const amigosCount =
    typeof displayProfile.amigosCount === "number"
      ? displayProfile.amigosCount
      : buddiesFeed.connections.length;



  const invalidateBuddyCaches = () => {
    void qc.invalidateQueries({ queryKey: getGetBuddiesQueryKey() });
    void qc.invalidateQueries({ queryKey: ["buddy-requests-received"] });
    void qc.invalidateQueries({ queryKey: ["buddy-requests-sent"] });
    void qc.invalidateQueries({ queryKey: getListNotificationsQueryKey() });
    void qc.invalidateQueries({ queryKey: getListConversationsQueryKey() });
  };

  const handleSendBuddyRequest = async () => {
    if (isSelf || isAdminViewer || isAlreadyAmigo || hasOutgoingRequest || isSendingRequest) return;
    setIsSendingRequest(true);
    try {
      await connectionApi.sendBuddyRequest(targetPersonId);
      setSentRequest(true);
      toast.success(`Buddy request sent to ${fullName}.`);
      invalidateBuddyCaches();
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 409) {
        const msg = err instanceof Error ? err.message.toLowerCase() : "";
        if (msg.includes("amigo") || msg.includes("connected")) {
          toast.info("You are already Amigos.");
        } else {
          setSentRequest(true);
          toast.info("Buddy request already pending.");
        }
        invalidateBuddyCaches();
      } else {
        toast.error(err instanceof Error ? err.message : "Could not send buddy request.");
      }
    } finally {
      setIsSendingRequest(false);
    }
  };

  const handleRespondRequest = async (action: "accept" | "ignore") => {
    if (isUpdatingRequest) return;
    const reqId = incomingRequestRecord?.id ?? incomingRequestRecord?.requestId;
    setIsUpdatingRequest(true);
    try {
      if (reqId !== undefined) {
        if (action === "accept") {
          await connectionApi.acceptBuddyRequest(String(reqId));
        } else {
          await connectionApi.rejectBuddyRequest(String(reqId));
        }
      } else {
        await respondConnection.mutateAsync({ personId: targetPersonId, data: { action } });
      }
      toast.success(
        action === "accept" ? `You and ${fullName} are now Amigos!` : "Request declined.",
      );
      invalidateBuddyCaches();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update request.");
    } finally {
      setIsUpdatingRequest(false);
    }
  };

  const handleCancelRequest = async () => {
    if (isUpdatingRequest) return;
    const reqId = outgoingRequestRecord?.id ?? outgoingRequestRecord?.requestId;
    setIsUpdatingRequest(true);
    try {
      if (reqId !== undefined) {
        await connectionApi.cancelBuddyRequest(String(reqId));
      } else {
        await respondConnection.mutateAsync({ personId: targetPersonId, data: { action: "ignore" } });
      }
      setSentRequest(false);
      toast.success("Buddy request cancelled.");
      invalidateBuddyCaches();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not cancel request.");
    } finally {
      setIsUpdatingRequest(false);
    }
  };

  const handleRemoveAmigo = async () => {
    if (isUpdatingRequest) return;
    if (!window.confirm(`Remove ${fullName} from your Amigos?`)) return;
    setIsUpdatingRequest(true);
    try {
      await connectionApi.removeAmigo(targetPersonId);
      toast.success(`Removed ${fullName} from your Amigos.`);
      invalidateBuddyCaches();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove Amigo.");
    } finally {
      setIsUpdatingRequest(false);
    }
  };

  const handleDeleteMemory = async (id: string | number) => {
    if (!window.confirm("Delete this memory?")) return;
    try {
      await memoryApi.deleteMemory(String(id));
      void qc.invalidateQueries({ queryKey: ["public-profile-memories", decodedParam] });
      setLightboxMemory(null);
      toast.success("Memory deleted.");
    } catch {
      toast.error("Could not delete memory.");
    }
  };

  return (
    <main className="page-shell" style={{ padding: "0 0 48px" }}>
      {/* Profile Photo Viewer Modal */}
      {profilePhotoOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${fullName} profile photo`}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background: "rgba(0,0,0,0.85)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
          onClick={() => setProfilePhotoOpen(false)}
        >
          <button
            type="button"
            aria-label="Close photo viewer"
            onClick={() => setProfilePhotoOpen(false)}
            style={{
              position: "fixed",
              top: 18,
              right: 18,
              background: "rgba(255,255,255,0.16)",
              border: "none",
              borderRadius: "50%",
              width: 38,
              height: 38,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "#fff",
            }}
          >
            <X size={20} />
          </button>
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: 480,
              width: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 12,
            }}
          >
            {displayProfile.profileImageUrl ? (
              <img
                src={displayProfile.profileImageUrl}
                alt={fullName}
                style={{
                  width: "100%",
                  maxHeight: "75vh",
                  objectFit: "contain",
                  borderRadius: 16,
                  background: "#111",
                  boxShadow: "0 20px 50px rgba(0,0,0,0.45)",
                }}
              />
            ) : (
              <div style={{ transform: "scale(1.35)", margin: "24px 0" }}>
                <Avatar
                  person={{
                    id: displayProfile.id ?? decodedParam,
                    name: fullName,
                    firstName: displayProfile.firstName,
                    lastName: displayProfile.lastName,
                    userName: displayProfile.userName,
                    profileImageUrl: displayProfile.profileImageUrl,
                  }}
                  size="xl"
                />
              </div>
            )}
            <p style={{ margin: 0, color: "#fff", fontWeight: 600, fontSize: 15 }}>
              {fullName}
            </p>
          </div>
        </div>
      )}

      {/* Amigos List Popup Modal */}
      {amigosModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Amigos list"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background: "rgba(0,0,0,0.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
          onClick={() => setAmigosModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#fff",
              borderRadius: 20,
              maxWidth: 420,
              width: "100%",
              maxHeight: "75vh",
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
              boxShadow: "0 20px 50px rgba(0,0,0,0.25)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "14px 18px",
                borderBottom: "1px solid #ece6de",
              }}
            >
              <strong style={{ fontSize: 16 }}>Amigos ({amigosCount})</strong>
              <button
                type="button"
                aria-label="Close Amigos list"
                onClick={() => setAmigosModalOpen(false)}
                style={{
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  padding: 4,
                  color: "#5a524a",
                }}
              >
                <X size={18} />
              </button>
            </div>
            <div style={{ overflowY: "auto", padding: "8px 0" }}>
              {userConnectionsQuery.isLoading ? (
                <div style={{ padding: 20 }}>
                  <LoadingRows count={3} />
                </div>
              ) : (() => {
                const list =
                  (userConnectionsQuery.data ?? []).length > 0
                    ? userConnectionsQuery.data!
                    : isSelf
                      ? (rawConnections as Array<Record<string, unknown>>)
                      : [];
                if (list.length === 0) {
                  return (
                    <p className="subtle" style={{ padding: "28px 18px", textAlign: "center", margin: 0 }}>
                      No Amigos yet.
                    </p>
                  );
                }
                return list.map((item, idx) => {
                  const u = (item.user as Record<string, unknown> | undefined) ?? item;
                  const uid = String(u.id ?? item.userId ?? item.personId ?? idx);
                  const uname = String(u.userName ?? "");
                  const name =
                    `${String(u.firstName ?? "")} ${String(u.lastName ?? "")}`.trim() ||
                    String(u.name ?? uname) ||
                    "Amigo";
                  const avatarUrl = String(u.profileImageUrl ?? u.avatarUrl ?? "");
                  return (
                    <Link
                      key={uid}
                      href={`/profile/${encodeURIComponent(uname || uid)}`}
                      onClick={() => setAmigosModalOpen(false)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: "10px 18px",
                        textDecoration: "none",
                        color: "inherit",
                      }}
                    >
                      <Avatar
                        person={{ id: uid, name, userName: uname, profileImageUrl: avatarUrl }}
                        size="sm"
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: 14, color: "#1a1816" }}>{name}</div>
                        {uname && <div style={{ fontSize: 12, color: "#8b7f75" }}>@{uname}</div>}
                      </div>
                    </Link>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Lightbox */}
      {lightboxMemory && (
        <MemoryLightbox
          memory={lightboxMemory}
          isOwner={isSelf}
          onClose={() => setLightboxMemory(null)}
          onDelete={handleDeleteMemory}
        />
      )}

      <div className="profile-public-container">
        <Link href="/explore" className="back-link" style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 16, marginBottom: 16 }}>
          <ArrowLeft size={15} /> Explore
        </Link>

        {/* ── Profile Header ── */}
        <section
          className="clan-card"
          style={{
            borderRadius: 24,
            overflow: "hidden",
            marginBottom: 20,
          }}
        >
          {/* Cover gradient strip */}
          <div
            style={{
              height: 120,
              background:
                "linear-gradient(125deg, #f3e6da 0%, #f8ede3 52%, rgba(255, 101, 69, 0.18) 100%)",
            }}
          />

          <div style={{ padding: "0 28px 28px" }}>
            {/* Avatar + actions row */}
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 20,
                alignItems: "flex-end",
                justifyContent: "space-between",
                marginTop: -50,
              }}
            >
              {/* Avatar */}
              <button
                type="button"
                onClick={() => setProfilePhotoOpen(true)}
                aria-label={`View ${fullName}'s profile photo`}
                style={{
                  borderRadius: "50%",
                  border: "4px solid #fff",
                  background: "#fff",
                  boxShadow: "0 8px 24px rgba(0,0,0,0.10)",
                  flexShrink: 0,
                  padding: 0,
                  cursor: "pointer",
                }}
              >
                <Avatar
                  person={{
                    id: displayProfile.id ?? decodedParam,
                    name: fullName,
                    firstName: displayProfile.firstName,
                    lastName: displayProfile.lastName,
                    userName: displayProfile.userName,
                    profileImageUrl: displayProfile.profileImageUrl,
                  }}
                  size="xl"
                />
              </button>

              {/* Action buttons (top-right) */}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", paddingTop: 54 }}>
                {isSelf ? (
                  <Link href="/profile" className="button button-dark">
                    <Pencil size={15} /> Edit Profile
                  </Link>
                ) : !isAdminViewer ? (
                  !isAuthenticated ? (
                    <Link
                      href={`/login?redirect=${encodeURIComponent(`/profile/${encodeURIComponent(decodedParam)}`)}`}
                      className="button button-dark"
                      onClick={() => {
                        window.sessionStorage.setItem(
                          `amigo:profile-pending-buddy:${decodedParam}`,
                          "1",
                        );
                      }}
                    >
                      <UserPlus size={15} /> Sign in to connect
                    </Link>
                  ) : isAlreadyAmigo ? (
                    <>
                      <Link
                        href={`/my-amigos?tab=chats&personId=${encodeURIComponent(targetPersonId)}`}
                        className="button button-dark"
                      >
                        <MessageCircle size={15} /> Message
                      </Link>
                      <button
                        type="button"
                        className="button button-light"
                        disabled={isUpdatingRequest}
                        onClick={handleRemoveAmigo}
                      >
                        <UserMinus size={15} /> Remove
                      </button>
                    </>
                  ) : hasIncomingRequest ? (
                    <>
                      <button
                        type="button"
                        className="button button-dark"
                        disabled={isUpdatingRequest}
                        onClick={() => handleRespondRequest("accept")}
                      >
                        <Check size={15} /> Accept Request
                      </button>
                      <button
                        type="button"
                        className="button button-light"
                        disabled={isUpdatingRequest}
                        onClick={() => handleRespondRequest("ignore")}
                      >
                        <X size={15} /> Reject
                      </button>
                    </>
                  ) : hasOutgoingRequest ? (
                    <>
                      <span className="participation-badge pending">
                        <Clock3 size={14} /> Request Sent
                      </span>
                      <button
                        type="button"
                        className="button button-light"
                        disabled={isUpdatingRequest}
                        onClick={handleCancelRequest}
                      >
                        <X size={15} /> Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="button button-dark"
                      disabled={isSendingRequest}
                      onClick={handleSendBuddyRequest}
                    >
                      <UserPlus size={15} />{" "}
                      {isSendingRequest ? "Sending..." : "Send Buddy Request"}
                    </button>
                  )
                ) : null}
              </div>
            </div>

            {/* Name + username + location */}
            <div style={{ marginTop: 14 }}>
              <h1
                className="display"
                style={{ margin: "0 0 4px", fontSize: "clamp(1.5rem, 3vw, 2rem)" }}
              >
                {fullName}
              </h1>
              <p className="subtle" style={{ margin: 0, fontSize: 14 }}>
                {displayProfile.userName ? `@${displayProfile.userName}` : ""}
                {displayProfile.city && (
                  <>
                    {displayProfile.userName ? " · " : ""}
                    <MapPin size={13} style={{ display: "inline", verticalAlign: "-2px", marginRight: 3 }} />
                    {displayProfile.city}
                  </>
                )}
              </p>
            </div>

            {/* Bio */}
            {displayProfile.bio && (
              <p style={{ marginTop: 10, marginBottom: 0, maxWidth: "72ch", color: "#36332e", lineHeight: 1.6 }}>
                {displayProfile.bio}
              </p>
            )}

            {/* Verification badges */}
            {(displayProfile.emailVerified || displayProfile.faceVerified) && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                {displayProfile.emailVerified && (
                  <span className="participation-badge going">
                    <CheckCircle2 size={13} /> Email verified
                  </span>
                )}
                {displayProfile.faceVerified && (
                  <span className="participation-badge accepted">
                    <CheckCircle2 size={13} /> Identity verified
                  </span>
                )}
              </div>
            )}

            {/* Interests (horizontally scrollable pill-shaped chips) */}
            {(interests.length > 0 || isSelf) && (
              <div
                style={{
                  display: "flex",
                  flexWrap: "nowrap",
                  alignItems: "center",
                  gap: 8,
                  marginTop: 14,
                  overflowX: "auto",
                  paddingBottom: 4,
                  scrollbarWidth: "none",
                }}
              >
                {interests.map((interest) => (
                  <span
                    key={interest}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      padding: "5px 12px",
                      borderRadius: 999,
                      border: "1px solid #e6dfd5",
                      background: "#fbfaf8",
                      color: "#2c2825",
                      fontSize: 13,
                      fontWeight: 500,
                      lineHeight: 1.2,
                      whiteSpace: "nowrap",
                    }}
                  >
                    <Sparkles size={12} style={{ color: "#ff6545", flexShrink: 0 }} />
                    {formatEnum(interest)}
                  </span>
                ))}
                {isSelf && (
                  <Link
                    href="/interests"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "5px 12px",
                      borderRadius: 999,
                      border: "1px dashed #d5cdc2",
                      background: "transparent",
                      color: "#5a524a",
                      fontSize: 12,
                      fontWeight: 600,
                      textDecoration: "none",
                    }}
                  >
                    <Pencil size={11} /> Edit Interests
                  </Link>
                )}
              </div>
            )}

            {/* Stats row */}
            <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl border border-[#ece6de] bg-[#fbfaf8] p-3.5 sm:max-w-[600px] sm:grid-cols-4">
              <button
                type="button"
                onClick={() => setAmigosModalOpen(true)}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  textAlign: "left",
                  cursor: "pointer",
                }}
              >
                <strong style={{ display: "block", fontSize: 18 }}>{amigosCount}</strong>
                <span className="subtle" style={{ fontSize: 12, textDecoration: "underline", textUnderlineOffset: 3 }}>
                  Amigos
                </span>
              </button>
              <div>
                <strong style={{ display: "block", fontSize: 18 }}>{attendedEvents.length}</strong>
                <span className="subtle" style={{ fontSize: 12 }}>Events Attended</span>
              </div>
              <div>
                <strong style={{ display: "block", fontSize: 18 }}>{hostedEvents.length}</strong>
                <span className="subtle" style={{ fontSize: 12 }}>Events Hosted</span>
              </div>
              <div>
                <strong style={{ display: "block", fontSize: 18 }}>{memoriesCount}</strong>
                <span className="subtle" style={{ fontSize: 12 }}>Travel Memories</span>
              </div>
            </div>
          </div>
        </section>

        {/* ── Three Primary Sections: POSTS | EVENTS | HOSTED EVENTS ── */}
        <div
          role="tablist"
          aria-label="Profile content sections"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "1px solid #ece6de",
            marginBottom: 16,
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", gap: 24, overflowX: "auto" }}>
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === "posts"}
              onClick={() => setActiveSection("posts")}
              style={{
                background: "none",
                border: "none",
                borderBottom: activeSection === "posts" ? "2px solid #111" : "2px solid transparent",
                padding: "10px 2px",
                fontSize: 13,
                fontWeight: 700,
                letterSpacing: 0.8,
                color: activeSection === "posts" ? "#111" : "#8b7f75",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              <ImageIcon size={15} /> POSTS ({memoriesCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === "events"}
              onClick={() => setActiveSection("events")}
              style={{
                background: "none",
                border: "none",
                borderBottom: activeSection === "events" ? "2px solid #111" : "2px solid transparent",
                padding: "10px 2px",
                fontSize: 13,
                fontWeight: 700,
                letterSpacing: 0.8,
                color: activeSection === "events" ? "#111" : "#8b7f75",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              <CalendarDays size={15} /> EVENTS ({attendedEvents.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === "hosted"}
              onClick={() => setActiveSection("hosted")}
              style={{
                background: "none",
                border: "none",
                borderBottom: activeSection === "hosted" ? "2px solid #111" : "2px solid transparent",
                padding: "10px 2px",
                fontSize: 13,
                fontWeight: 700,
                letterSpacing: 0.8,
                color: activeSection === "hosted" ? "#111" : "#8b7f75",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              <Sparkles size={15} /> HOSTED EVENTS ({hostedEvents.length})
            </button>
          </div>

          {isSelf && activeSection === "posts" && (
            <Link href="/profile" className="button button-light" style={{ fontSize: 13, marginBottom: 6 }}>
              <Camera size={14} /> Add Photos
            </Link>
          )}
        </div>

        {/* ── 1. POSTS (Travel Memories & Photo Posts Only) ── */}
        {activeSection === "posts" && (
          (memoriesQuery.data ?? []).filter((m) => Boolean(m.imageUrl)).length > 0 ? (
            <div className="profile-feed-grid" style={{ marginTop: 4 }}>
              {(memoriesQuery.data ?? [])
                .filter((m) => Boolean(m.imageUrl))
                .map((memory, idx) => (
                  <button
                    key={`mem-${memory.id ?? idx}`}
                    type="button"
                    className="profile-feed-item"
                    onClick={() => setLightboxMemory(memory)}
                    aria-label={memory.caption ?? "Travel memory"}
                    style={{
                      border: "none",
                      padding: 0,
                      background: "#e8ded2",
                      width: "100%",
                      textAlign: "left",
                    }}
                  >
                    <img
                      src={memory.imageUrl}
                      alt={memory.caption ?? "Travel memory"}
                      loading="lazy"
                    />
                    <div className="profile-feed-item-overlay">
                      {memory.caption && (
                        <span style={{ color: "#fff", fontSize: 12, fontWeight: 600, lineHeight: 1.3 }}>
                          {memory.caption}
                        </span>
                      )}
                    </div>
                  </button>
                ))}
            </div>
          ) : (
            <div
              style={{
                textAlign: "center",
                padding: "56px 24px",
                background: "#fbfaf8",
                borderRadius: 20,
                color: "#9a8c82",
              }}
            >
              <ImageIcon size={36} style={{ opacity: 0.3, marginBottom: 12 }} />
              <p style={{ margin: 0, fontWeight: 600, fontSize: 15 }}>
                {isSelf ? "Your story starts here" : "No posts yet."}
              </p>
              {isSelf && (
                <>
                  <p style={{ margin: "6px 0 16px", fontSize: 13 }}>
                    Share your travel memories and personal photo posts on your profile.
                  </p>
                  <Link href="/profile" className="button button-dark" style={{ fontSize: 13 }}>
                    <Camera size={14} /> Add Travel Photos
                  </Link>
                </>
              )}
            </div>
          )
        )}

        {/* ── 2. EVENTS (Upcoming & Previous) ── */}
        {activeSection === "events" && (
          <section>
            <div style={{ display: "flex", gap: 8, marginBottom: 18 }}>
              <button
                type="button"
                className={`button ${eventsSubTab === "upcoming" ? "button-dark" : "button-light"}`}
                style={{ fontSize: 13, padding: "6px 14px" }}
                onClick={() => setEventsSubTab("upcoming")}
              >
                Upcoming ({upcomingAttendedEvents.length})
              </button>
              <button
                type="button"
                className={`button ${eventsSubTab === "previous" ? "button-dark" : "button-light"}`}
                style={{ fontSize: 13, padding: "6px 14px" }}
                onClick={() => setEventsSubTab("previous")}
              >
                Previous ({previousAttendedEvents.length})
              </button>
            </div>

            {eventsSubTab === "upcoming" ? (
              upcomingAttendedEvents.length > 0 ? (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {upcomingAttendedEvents.map((event) => (
                    <PublicEventCard key={event.id} event={event} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No upcoming events"
                  text="No upcoming events with confirmed participation yet."
                  href="/events"
                  cta="Browse Events"
                />
              )
            ) : previousAttendedEvents.length > 0 ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {previousAttendedEvents.map((event) => (
                  <PublicEventCard key={event.id} event={event} />
                ))}
              </div>
            ) : (
              <EmptyState
                title="No previous events"
                text="Past events this member participated in will appear here."
              />
            )}
          </section>
        )}

        {/* ── 3. HOSTED EVENTS ── */}
        {activeSection === "hosted" && (
          hostedEvents.length > 0 ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {hostedEvents.map((event) => (
                <PublicEventCard key={event.id} event={event} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No hosted events yet"
              text="This member hasn't hosted any public events yet."
              href="/events"
              cta="Browse Events"
            />
          )
        )}
      </div>
    </main>
  );
}
