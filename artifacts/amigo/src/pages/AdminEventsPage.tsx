import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MapPin,
  MessageSquareText,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";

import {
  adminEventApi,
  type AdminEventAction,
  type AdminEventResponse,
} from "../api/adminEventApi";
import type { EventRequestDTO, EventResponse } from "../api/eventApi";
import { useAuth } from "../auth/AuthProvider";
import { CreateEventModal, toInterestCategory } from "../components/CreateEventModal";
import { EventJoinRequestsManager } from "../components/EventJoinRequestsManager";
import { Avatar, ErrorState, LoadingRows, PageTitle } from "../components/amigo-ui";
import {
  eventQueryKeys,
  useCreatedByMeEvents,
  useDeleteEventMutation,
  useEventJoinRequests,
  useEventParticipants,
} from "../hooks/use-events";

function formatAdminDate(value: string | null | undefined) {
  if (!value) return "Not provided";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
}

function formatAdminEnum(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function isUpcomingOrCurrentEvent(startDateTime?: string | null, endDateTime?: string | null): boolean {
  const refDate = endDateTime || startDateTime;
  if (!refDate) return true;
  const ts = new Date(refDate).getTime();
  if (Number.isNaN(ts)) return true;
  return ts >= Date.now();
}

export default function AdminEventsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === "ADMIN";

  const [adminTab, setAdminTab] = useState<"manage" | "review">("manage");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [adminNotes, setAdminNotes] = useState("");
  const [messageToSubmitter, setMessageToSubmitter] = useState("");
  const [actionError, setActionError] = useState("");

  // Admin Event Management state
  const [formOpen, setFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventResponse | null>(null);
  const [managingEvent, setManagingEvent] = useState<EventResponse | null>(null);
  const [regTab, setRegTab] = useState<"confirmed" | "requests">("confirmed");
  const [regSearch, setRegSearch] = useState("");
  const [regStatusFilter, setRegStatusFilter] = useState("");
  const [regPage, setRegPage] = useState(0);
  const regPageSize = 12;

  const createdEventsQuery = useCreatedByMeEvents(isAdmin);
  const deleteEventMutation = useDeleteEventMutation();
  const registrationsQuery = useEventParticipants(
    managingEvent?.id ?? "",
    isAdmin && Boolean(managingEvent),
  );
  const joinRequestsQuery = useEventJoinRequests(
    managingEvent?.id ?? "",
    isAdmin && Boolean(managingEvent),
  );

  const pendingQuery = useQuery({
    queryKey: ["admin-pending-events"],
    queryFn: adminEventApi.getPending,
    enabled: isAdmin,
  });
  const detailQuery = useQuery({
    queryKey: ["admin-event", selectedId],
    queryFn: () => adminEventApi.getEvent(selectedId!),
    enabled: isAdmin && selectedId !== null,
  });
  const decisionMutation = useMutation({
    mutationFn: ({
      action,
      eventVersion,
      eventId,
    }: {
      action: AdminEventAction;
      eventVersion: number;
      eventId: number;
    }) =>
      adminEventApi.decide(eventId, action, {
        eventVersion,
        adminNotes: adminNotes.trim(),
        messageToSubmitter: messageToSubmitter.trim(),
      }),
    onSuccess: async (_result, variables) => {
      setActionError("");
      const remaining =
        queryClient
          .getQueryData<AdminEventResponse[]>(["admin-pending-events"])
          ?.filter((item) => item.event?.id !== variables.eventId) ?? [];
      queryClient.setQueryData(["admin-pending-events"], remaining);
      setSelectedId(remaining[0]?.event?.id ?? null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin-pending-events"] }),
        queryClient.invalidateQueries({ queryKey: eventQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: ["approved-events"] }),
        queryClient.invalidateQueries({ queryKey: ["home-approved-events"] }),
        queryClient.invalidateQueries({ queryKey: ["explore-curated-events"] }),
      ]);
    },
    onError: (error) => {
      setActionError(
        error instanceof Error
          ? error.message
          : "The event decision could not be saved.",
      );
    },
  });

  const upcomingCreatedEvents = useMemo(
    () =>
      (createdEventsQuery.data ?? []).filter((evt) =>
        isUpcomingOrCurrentEvent(evt.startTime, evt.endTime),
      ),
    [createdEventsQuery.data],
  );

  const upcomingPendingEvents = useMemo(
    () =>
      (pendingQuery.data ?? []).filter((item) =>
        isUpcomingOrCurrentEvent(item.event.startTime, item.event.endTime),
      ),
    [pendingQuery.data],
  );

  useEffect(() => {
    if (selectedId === null && upcomingPendingEvents.length) {
      const firstId = upcomingPendingEvents[0]?.event?.id;
      if (typeof firstId === "number") {
        setSelectedId(firstId);
      }
    }
  }, [upcomingPendingEvents, selectedId]);

  useEffect(() => {
    if (detailQuery.data) {
      setAdminNotes(detailQuery.data.verification?.adminNotes ?? "");
      setMessageToSubmitter(
        detailQuery.data.verification?.messageToSubmitter ?? "",
      );
      setActionError("");
    }
  }, [detailQuery.data]);

  const editingInitialValues = useMemo<Partial<EventRequestDTO> | undefined>(() => {
    if (!editingEvent) return undefined;
    return {
      title: editingEvent.title ?? "",
      description: editingEvent.description ?? "",
      category: toInterestCategory(String(editingEvent.category ?? "MUSIC")),
      tags: editingEvent.tags ?? [],
      venueName: editingEvent.venueName ?? "",
      address: editingEvent.address ?? "",
      latitude: editingEvent.latitude ?? 0,
      longitude: editingEvent.longitude ?? 0,
      startTime: editingEvent.startTime ?? "",
      endTime: editingEvent.endTime ?? "",
      budget: editingEvent.budget ?? null,
      organizerName: editingEvent.organizerName ?? "My Amigo",
      officialUrl: editingEvent.officialUrl ?? "",
      ticketUrl: editingEvent.ticketUrl ?? "",
      posterUrl: editingEvent.posterUrl ?? "",
      supportingInformation: "",
      capacity: editingEvent.capacity ?? null,
    };
  }, [editingEvent]);

  const confirmedRegistrations = useMemo(() => {
    const raw = Array.isArray(registrationsQuery.data)
      ? registrationsQuery.data
      : [];
    return raw.filter((p) => p.role?.toUpperCase() !== "ADMIN");
  }, [registrationsQuery.data]);

  const filteredRegistrations = useMemo(() => {
    const q = regSearch.trim().toLowerCase();
    const statusTarget = regStatusFilter.trim().toUpperCase();
    return confirmedRegistrations.filter((p) => {
      const name = `${p.firstName ?? ""} ${p.lastName ?? ""} ${p.userName ?? ""}`.toLowerCase();
      if (q && !name.includes(q)) return false;
      const pStatus = (p.registrationStatus || "Confirmed").toUpperCase();
      if (statusTarget && pStatus !== statusTarget) return false;
      return true;
    });
  }, [confirmedRegistrations, regSearch, regStatusFilter]);

  const regTotalPages = Math.max(
    1,
    Math.ceil(filteredRegistrations.length / regPageSize),
  );
  const pagedRegistrations = filteredRegistrations.slice(
    regPage * regPageSize,
    (regPage + 1) * regPageSize,
  );
  const pendingJoinRequestsCount = useMemo(() => {
    const raw = Array.isArray(joinRequestsQuery.data)
      ? joinRequestsQuery.data
      : [];
    return raw.filter((r) => r.status === "PENDING").length;
  }, [joinRequestsQuery.data]);

  if (user?.role !== "ADMIN") {
    return (
      <main className="page-shell content-page admin-denied">
        <ShieldCheck size={30} />
        <h1 className="display">Admin access required</h1>
        <p>This event review portal is only available to administrators.</p>
        <Link href="/" className="button button-dark">Go to home</Link>
      </main>
    );
  }

  const submitDecision = (action: AdminEventAction) => {
    const eventVersion = detailQuery.data?.eventVersion;
    if (eventVersion === undefined || selectedId === null) return;
    setActionError("");
    decisionMutation.mutate({ action, eventVersion, eventId: selectedId });
  };

  const selectedEvent = detailQuery.data;

  const openCreateForm = () => {
    setEditingEvent(null);
    setFormOpen(true);
  };

  const openEditForm = (event: EventResponse) => {
    setEditingEvent(event);
    setFormOpen(true);
  };

  const handleDeleteAdminEvent = (event: EventResponse) => {
    if (!window.confirm(`Cancel/delete "${event.title}"?`)) return;
    deleteEventMutation.mutate(event.id, {
      onSuccess: () => {
        if (managingEvent?.id === event.id) setManagingEvent(null);
      },
    });
  };

  return (
    <main className="page-shell content-page admin-events-page">
      <Link href="/" className="back-link">
        <ArrowLeft size={15} /> Home
      </Link>
      <PageTitle
        eyebrow="ADMINISTRATION"
        title="Admin Event Portal"
        description="Publish official events, manage registrations, and review community submissions."
        action={
          <button
            type="button"
            className="button button-dark"
            onClick={openCreateForm}
          >
            <Plus size={16} /> Publish Event
          </button>
        }
      />

      <div className="discover-tabs" role="tablist" aria-label="Admin portal sections">
        <button
          type="button"
          role="tab"
          aria-selected={adminTab === "manage"}
          className={`discover-tab ${adminTab === "manage" ? "active" : ""}`}
          onClick={() => setAdminTab("manage")}
        >
          Manage &amp; Publish Events ({upcomingCreatedEvents.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={adminTab === "review"}
          className={`discover-tab ${adminTab === "review" ? "active" : ""}`}
          onClick={() => setAdminTab("review")}
        >
          Pending Review ({upcomingPendingEvents.length})
        </button>
      </div>

      {adminTab === "manage" && (
        <section style={{ marginTop: 12 }}>
          <CreateEventModal
            open={formOpen}
            onClose={() => {
              setFormOpen(false);
              setEditingEvent(null);
            }}
            mode={editingEvent ? "edit" : "create"}
            variant="admin"
            initialValues={editingInitialValues}
            eventId={editingEvent?.id}
            onSuccess={() => {
              void queryClient.invalidateQueries({ queryKey: eventQueryKeys.all });
              void queryClient.invalidateQueries({ queryKey: eventQueryKeys.createdByMe });
              void queryClient.invalidateQueries({ queryKey: ["approved-events"] });
              void queryClient.invalidateQueries({ queryKey: ["home-approved-events"] });
              void queryClient.invalidateQueries({ queryKey: ["explore-curated-events"] });
            }}
          />

          {createdEventsQuery.isLoading ? (
            <LoadingRows count={3} />
          ) : createdEventsQuery.isError ? (
            <ErrorState retry={() => void createdEventsQuery.refetch()} />
          ) : upcomingCreatedEvents.length ? (
            <div className="admin-events-manage-grid">
              {upcomingCreatedEvents.map((evt) => {
                const count = evt.participantCount ?? evt.attendeeCount ?? 0;
                return (
                  <article key={evt.id} className="clan-card" style={{ padding: 18 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
                      <div>
                        <span className="eyebrow">{formatAdminEnum(evt.category)} · {formatAdminEnum(evt.status)}</span>
                        <h3 style={{ marginTop: 4 }}>{evt.title}</h3>
                      </div>
                      <span className="participation-badge going">
                        <Users size={13} />
                        {evt.capacity ? `${count} / ${evt.capacity}` : `${count} registered`}
                      </span>
                    </div>
                    <p className="subtle" style={{ marginTop: 6 }}>
                      <CalendarDays size={14} /> {formatAdminDate(evt.startTime)}
                    </p>
                    <p className="subtle">
                      <MapPin size={14} /> {[evt.venueName, evt.city || evt.address].filter(Boolean).join(" · ") || "Location TBD"}
                    </p>

                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
                      <button
                        type="button"
                        className="button button-dark"
                        onClick={() => {
                          setManagingEvent(evt);
                          setRegTab("confirmed");
                          setRegSearch("");
                          setRegStatusFilter("");
                          setRegPage(0);
                        }}
                      >
                        <Users size={14} /> Registrations
                      </button>
                      <button
                        type="button"
                        className="button button-light"
                        onClick={() => openEditForm(evt)}
                      >
                        <Pencil size={14} /> Edit
                      </button>
                      <button
                        type="button"
                        className="button button-light"
                        disabled={deleteEventMutation.isPending}
                        onClick={() => handleDeleteAdminEvent(evt)}
                      >
                        <Trash2 size={14} /> Cancel / Delete
                      </button>
                      <Link href={`/events/${evt.id}`} className="button button-light">
                        View page
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="admin-queue-empty">
              <Check size={21} />
              <strong>No admin events published yet</strong>
              <span>Click &ldquo;Publish Event&rdquo; to create your first official event.</span>
            </div>
          )}

          {managingEvent && (
            <div
              className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
              onClick={() => setManagingEvent(null)}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label={`Registrations for ${managingEvent.title}`}
                onClick={(e) => e.stopPropagation()}
                className="flex max-h-[88vh] w-full max-w-[920px] flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#ece6de] px-6 py-5">
                  <div className="min-w-0 flex-1">
                    <span className="eyebrow">EVENT REGISTRATIONS</span>
                    <h2 style={{ margin: "4px 0 0", fontSize: 22 }}>
                      {managingEvent.title}
                    </h2>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="participation-badge going">
                      <Users size={13} />
                      {managingEvent.capacity
                        ? `${confirmedRegistrations.length} / ${managingEvent.capacity} registered`
                        : `${confirmedRegistrations.length} registered`}
                    </span>
                    <button
                      type="button"
                      className="button button-light"
                      onClick={() => setManagingEvent(null)}
                    >
                      <X size={16} /> Close
                    </button>
                  </div>
                </div>

                <div className="border-b border-[#ece6de] px-6 pt-3">
                  <div
                    className="discover-tabs"
                    role="tablist"
                    aria-label="Registration sections"
                    style={{ marginBottom: 0 }}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={regTab === "confirmed"}
                      className={`discover-tab ${regTab === "confirmed" ? "active" : ""}`}
                      onClick={() => setRegTab("confirmed")}
                    >
                      <Users size={15} />
                      Confirmed Registrations ({confirmedRegistrations.length})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={regTab === "requests"}
                      className={`discover-tab ${regTab === "requests" ? "active" : ""}`}
                      onClick={() => setRegTab("requests")}
                    >
                      <MessageSquareText size={15} />
                      Pending Join Requests ({pendingJoinRequestsCount})
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto px-6 py-5">
                  {regTab === "confirmed" ? (
                    <>
                      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_200px]">
                        <label className="discover-filter-input-wrap">
                          <Search size={15} aria-hidden="true" />
                          <input
                            type="search"
                            value={regSearch}
                            onChange={(e) => {
                              setRegSearch(e.target.value);
                              setRegPage(0);
                            }}
                            placeholder="Search by name or @username..."
                            aria-label="Search registered users"
                          />
                        </label>
                        <label className="discover-filter-input-wrap">
                          <select
                            value={regStatusFilter}
                            onChange={(e) => {
                              setRegStatusFilter(e.target.value);
                              setRegPage(0);
                            }}
                            aria-label="Filter by registration status"
                          >
                            <option value="">All statuses</option>
                            <option value="CONFIRMED">Confirmed</option>
                            <option value="GOING">Going</option>
                            <option value="ACCEPTED">Accepted</option>
                          </select>
                        </label>
                      </div>

                      {registrationsQuery.isLoading ? (
                        <LoadingRows count={3} />
                      ) : registrationsQuery.isError ? (
                        <ErrorState
                          retry={() => void registrationsQuery.refetch()}
                        />
                      ) : pagedRegistrations.length ? (
                        <>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {pagedRegistrations.map((p) => {
                              const name =
                                `${p.firstName ?? ""} ${p.lastName ?? ""}`.trim() ||
                                p.userName ||
                                "Member";
                              const profileTarget = p.userName || String(p.userId);
                              return (
                                <Link
                                  key={String(p.userId)}
                                  href={`/profile/${encodeURIComponent(profileTarget)}`}
                                  className="event-participant-card"
                                >
                                  <Avatar
                                    person={{
                                      id: p.userId,
                                      name,
                                      firstName: p.firstName,
                                      lastName: p.lastName,
                                      userName: p.userName,
                                      profileImageUrl: p.profileImageUrl,
                                    }}
                                    size="sm"
                                  />
                                  <div>
                                    <strong>{name}</strong>
                                    {p.userName && <span>@{p.userName}</span>}
                                  </div>
                                  <span className="participation-badge going">
                                    <Check size={12} />
                                    {p.registrationStatus || "Confirmed"}
                                  </span>
                                </Link>
                              );
                            })}
                          </div>

                          {regTotalPages > 1 && (
                            <div className="discover-pagination mt-5">
                              <button
                                type="button"
                                className="button button-light"
                                disabled={regPage <= 0}
                                onClick={() =>
                                  setRegPage((p) => Math.max(0, p - 1))
                                }
                              >
                                <ChevronLeft size={16} /> Previous
                              </button>
                              <span>
                                Page {regPage + 1} of {regTotalPages}
                              </span>
                              <button
                                type="button"
                                className="button button-light"
                                disabled={regPage + 1 >= regTotalPages}
                                onClick={() => setRegPage((p) => p + 1)}
                              >
                                Next <ChevronRight size={16} />
                              </button>
                            </div>
                          )}
                        </>
                      ) : (
                        <p className="subtle">
                          {regSearch || regStatusFilter
                            ? "No registered users match your search or filter."
                            : "No confirmed registrations yet for this event."}
                        </p>
                      )}
                    </>
                  ) : (
                    <EventJoinRequestsManager
                      eventId={String(managingEvent.id)}
                    />
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {adminTab === "review" && (
      <div className="admin-review-layout">
        <aside className="admin-review-queue">
          <div className="admin-queue-heading">
            <h2>Pending review</h2>
            <span>{upcomingPendingEvents.length}</span>
          </div>
          {pendingQuery.isLoading ? (
            <LoadingRows count={3} />
          ) : pendingQuery.isError ? (
            <ErrorState retry={() => void pendingQuery.refetch()} />
          ) : upcomingPendingEvents.length ? (
            <div className="admin-queue-list">
              {upcomingPendingEvents.map((item) => (
                <button
                  type="button"
                  key={item.event?.id ?? Math.random()}
                  className={`admin-queue-item${selectedId === item.event?.id ? " is-selected" : ""}`}
                  onClick={() => {
                    if (typeof item.event?.id === "number") {
                      setSelectedId(item.event.id);
                    }
                  }}
                >
                  <span>{formatAdminEnum(item.event?.category ?? "MUSIC")}</span>
                  <strong>{item.event?.title ?? "Untitled event"}</strong>
                  <small>{item.verification?.submittedByEmail ?? "Unknown submitter"}</small>
                  <small>{formatAdminDate(item.verification?.submittedAt)}</small>
                </button>
              ))}
            </div>
          ) : (
            <div className="admin-queue-empty">
              <Check size={21} />
              <strong>Queue is clear</strong>
              <span>No events are waiting for review.</span>
            </div>
          )}
        </aside>

        <section className="admin-review-detail">
          {!selectedId ? (
            <div className="admin-detail-empty">
              <MessageSquareText size={28} />
              <h2>Select a submission</h2>
              <p>Choose an event from the review queue to inspect it.</p>
            </div>
          ) : detailQuery.isLoading ? (
            <LoadingRows count={4} />
          ) : detailQuery.isError ? (
            <ErrorState retry={() => void detailQuery.refetch()} />
          ) : selectedEvent ? (
            <>
              {(selectedEvent.verification?.posterUrl ||
                selectedEvent.event?.posterUrl) && (
                <img
                  className="admin-review-poster"
                  src={
                    selectedEvent.verification?.posterUrl ??
                    selectedEvent.event?.posterUrl ??
                    ""
                  }
                  alt=""
                />
              )}
              <div className="admin-detail-title">
                <div>
                  <span className="eyebrow">
                    {formatAdminEnum(selectedEvent.event?.category ?? "MUSIC")} ·{" "}
                    {(selectedEvent.event?.status ?? "PENDING_REVIEW").replaceAll("_", " ")}
                  </span>
                  <h2>{selectedEvent.event?.title ?? "Untitled event"}</h2>
                </div>
                <span className="admin-version">
                  Version {selectedEvent.eventVersion ?? 1}
                </span>
              </div>

              <p className="admin-review-description">
                {selectedEvent.event?.description || "No description provided."}
              </p>

              <div className="admin-event-facts">
                <p><CalendarDays size={16} />{formatAdminDate(selectedEvent.event?.startTime)}</p>
                <p><MapPin size={16} />{selectedEvent.event?.venueName || "Venue not provided"}{selectedEvent.event?.address ? ` · ${selectedEvent.event.address}` : ""}</p>
                <p><strong>Organizer</strong>{selectedEvent.event?.organizerName || "Not provided"}</p>
                <p><strong>Submitted by</strong>{selectedEvent.verification?.submittedByEmail ?? "Unknown submitter"}</p>
                {selectedEvent.event?.budget !== null && selectedEvent.event?.budget !== undefined && (
                  <p><strong>Budget</strong>{selectedEvent.event.budget}</p>
                )}
              </div>

              {(selectedEvent.event?.tags?.length ?? 0) > 0 && (
                <div className="tag-row admin-review-tags">
                  {(selectedEvent.event?.tags ?? []).map((tag) => (
                    <span className="tag" key={tag}>{formatAdminEnum(tag)}</span>
                  ))}
                </div>
              )}

              <div className="admin-evidence-links">
                {[
                  ["Official event page", selectedEvent.verification?.officialUrl],
                  ["Ticket page", selectedEvent.verification?.ticketUrl],
                  ["Poster source", selectedEvent.verification?.posterUrl],
                ].map(([label, url]) =>
                  url ? (
                    <a href={url} target="_blank" rel="noreferrer" key={label}>
                      {label}<ExternalLink size={14} />
                    </a>
                  ) : null,
                )}
              </div>

              {selectedEvent.verification?.supportingInformation && (
                <div className="admin-supporting-info">
                  <strong>Supporting information</strong>
                  <p>{selectedEvent.verification.supportingInformation}</p>
                </div>
              )}

              <div className="admin-decision-form">
                <label>
                  Message to submitter
                  <textarea
                    value={messageToSubmitter}
                    maxLength={1000}
                    onChange={(event) => setMessageToSubmitter(event.target.value)}
                    placeholder="Explain any decision or information needed"
                  />
                  <small>{messageToSubmitter.length}/1000</small>
                </label>
                <label>
                  Admin notes <span>Only visible to admins</span>
                  <textarea
                    value={adminNotes}
                    maxLength={2000}
                    onChange={(event) => setAdminNotes(event.target.value)}
                    placeholder="Internal review notes"
                  />
                  <small>{adminNotes.length}/2000</small>
                </label>

                {actionError && (
                  <p className="admin-action-error" role="alert">{actionError}</p>
                )}

                <div className="admin-decision-actions">
                  <button
                    type="button"
                    className="button button-dark"
                    disabled={decisionMutation.isPending}
                    onClick={() => submitDecision("approve")}
                  >
                    <Check size={16} />Approve
                  </button>
                  <button
                    type="button"
                    className="button button-light"
                    disabled={decisionMutation.isPending || !messageToSubmitter.trim()}
                    onClick={() => submitDecision("request-information")}
                  >
                    Request information
                  </button>
                  <button
                    type="button"
                    className="button admin-reject-button"
                    disabled={decisionMutation.isPending || !messageToSubmitter.trim()}
                    onClick={() => submitDecision("reject")}
                  >
                    <X size={16} />Reject
                  </button>
                </div>
              </div>
            </>
          ) : null}
        </section>
      </div>
      )}
    </main>
  );
}
