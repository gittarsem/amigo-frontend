import api from "./axios";
import type { EventResponse } from "./eventApi";

export type AdminEventDecisionRequest = {
  eventVersion: number;
  adminNotes: string;
  messageToSubmitter: string;
};

export type AdminEventResponse = {
  event: EventResponse;
  eventVersion: number;
  verification: {
    id: number;
    decision: string;
    officialUrl: string | null;
    ticketUrl: string | null;
    posterUrl: string | null;
    supportingInformation: string | null;
    adminNotes: string | null;
    messageToSubmitter: string | null;
    submittedByUserId: number;
    submittedByEmail: string;
    reviewedByUserId: number | null;
    submittedAt: string | null;
    reviewedAt: string | null;
  };
};

export type AdminEventAction =
  | "approve"
  | "reject"
  | "request-information";

export const adminEventApi = {
  getPending: () => api.get<AdminEventResponse[]>("/api/admin/events/pending"),
  getEvent: (id: number) =>
    api.get<AdminEventResponse>(`/api/admin/events/${id}`),
  decide: (
    id: number,
    action: AdminEventAction,
    request: AdminEventDecisionRequest,
  ) =>
    api.post<AdminEventResponse>(
      `/api/admin/events/${id}/${action}`,
      request,
    ),
};
