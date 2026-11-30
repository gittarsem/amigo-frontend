/** Types for the attendee / connection-request / chat flow */

export type EventAttendee = {
  id: string;
  name: string;
  avatarUrl: string;
  bio: string;
  interests: string[];
  match: number;
  location: string;
  distance: string;
};

export type ConnectionRequest = {
  id: string;
  eventId: string;
  fromUserId: string;
  fromUserName: string;
  fromUserAvatar: string;
  toUserId: string;
  toUserName: string;
  toUserAvatar: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED";
  createdAt: string;
};

export type ConnectionRequestsResponse = {
  incoming: ConnectionRequest[];
  outgoing: ConnectionRequest[];
};

export type UserPublicProfile = {
  id: string;
  userName: string;
  firstName: string;
  lastName: string;
  bio: string;
  profileImageUrl: string;
  city: string;
  interests: string[];
  emailVerified: boolean;
  faceVerified: boolean;
};

export type ChatRoom = {
  chatId: string;
  participants: string[];
};

export type ConnectionNotification = {
  id: string;
  type: "CONNECTION_REQUEST" | "CONNECTION_ACCEPTED";
  eventId: string;
  eventTitle: string;
  fromUserId: string;
  fromUserName: string;
  fromUserAvatar: string;
  read: boolean;
  createdAt: string;
};
