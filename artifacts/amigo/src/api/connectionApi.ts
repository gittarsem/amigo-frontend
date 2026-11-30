import api from "./axios";
import type {
  EventAttendee,
  ConnectionRequest,
  ConnectionRequestsResponse,
  ChatRoom,
} from "../types/connections";

export const connectionApi = {
  /** Get people who opted in to show they're attending this event */
  getAttendees: (eventId: string) =>
    api.get<EventAttendee[]>(`/api/events/${eventId}/attendees?optIn=true`),

  /** Send a connection request to another attendee on a specific event */
  sendRequest: (eventId: string, targetUserId: string) =>
    api.post<ConnectionRequest>(`/api/events/${eventId}/requests`, {
      targetUserId,
    }),

  /** Get all incoming & outgoing connection requests for an event */
  getRequests: (eventId: string) =>
    api.get<ConnectionRequestsResponse>(`/api/events/${eventId}/requests`),

  /** Accept or reject a connection request */
  respondToRequest: (requestId: string, status: "ACCEPTED" | "REJECTED") =>
    api.put<ConnectionRequest & { chatId?: string }>(
      `/api/requests/${requestId}`,
      { status },
    ),

  /** Create a chat room after a request is accepted */
  createChat: (participants: string[]) =>
    api.post<ChatRoom>("/api/chats", { participants }),

  /** Send a buddy request (persists PENDING request + creates BUDDY_REQUEST notification) */
  sendBuddyRequest: (receiverId: string | number) =>
    api.post<{ id?: string | number; status?: string }>("/api/buddies/requests", {
      receiverId: Number.isFinite(Number(receiverId)) ? Number(receiverId) : receiverId,
    }),

  /** Get incoming buddy requests */
  getReceivedRequests: () =>
    api.get<Array<Record<string, unknown>>>("/api/buddies/requests/received"),

  /** Get outgoing buddy requests */
  getSentRequests: () =>
    api.get<Array<Record<string, unknown>>>("/api/buddies/requests/sent"),

  /** Accept a buddy request */
  acceptBuddyRequest: (requestId: string | number) =>
    api.patch(`/api/connections/${requestId}/respond`, { action: "accept" }),

  /** Reject a buddy request */
  rejectBuddyRequest: (requestId: string | number) =>
    api.patch(`/api/connections/${requestId}/respond`, { action: "reject" }),

  /** Cancel an outgoing buddy request */
  cancelBuddyRequest: (requestId: string | number) =>
    api.delete(`/api/buddies/requests/${requestId}`),

  /** Remove an Amigo */
  removeAmigo: (personId: string | number) =>
    api.delete(`/api/connections/${personId}`),

  /** Get public Amigos list for a user */
  getUserConnections: (username: string) =>
    api.get<Array<Record<string, unknown>>>(
      `/api/users/${encodeURIComponent(username)}/connections`,
    ),
};
