# Backend APIs Required for BuddySync Frontend

The following backend endpoints, query parameters, and response fields are required for full end-to-end functionality without client-side fallbacks.

---

## 1. My Amigos (`/my-amigos`) — Outgoing Connection Requests

- **`GET /api/buddies`** (or dedicated **`GET /api/buddies/requests/sent`**)
  - **Current state:** Returns `upcomingPlans`, `requests` (incoming), `connections`, and `suggestions`, but does not include outgoing/sent connection requests.
  - **Required:** Include `outgoingRequests` (array of `Person` / connection request objects) in `GET /api/buddies` or expose `GET /api/buddies/requests/sent`.
- **`DELETE /api/connections/requests/{requestId}`** (or `DELETE /api/buddies/requests/{personId}`)
  - **Current state:** No endpoint exists to cancel a pending outgoing connection request.
  - **Required:** Allow the requester to cancel a pending outgoing connection request from the **Requests Sent** tab.

---

## 2. Public User Profile (`/profile/:username`)

- **`GET /api/users/{username}/profile`** (or **`GET /api/profile/public/{username}`**)
  - **Current state:** `profileApi.getPublicProfile(userId)` calls `GET /api/users/{userId}/profile`. Public event cards and `EventPage` link to `/profile/:username`.
  - **Required:** Support resolving public profiles by `username` (returning only public fields: `id`, `userName`, `firstName`, `lastName`, `bio`, `profileImageUrl`, `city`, `interests`, `emailVerified`, `faceVerified` — never private fields like `email`, `phone`, `dateOfBirth`, or `ADMIN` accounts).
- **`GET /api/users/{username}/events`** (optional convenience endpoint)
  - **Current state:** Frontend filters `GET /api/events` by `createdByUserName`.
  - **Required:** Server-side paginated endpoint returning `APPROVED` non-admin events created by that user.

---

## 3. Events Discovery & Filtering (`GET /api/events`)

- **Query parameters:**
  - `source` / `sourceType` (`ADMIN` | `USER`)
  - `startDate` & `endDate` (ISO date `YYYY-MM-DD` range filtering)
  - `maxBudget` / `freeOnly` (server-side price/budget filtering)
  - `sort` (`upcoming` | `recent` | `popular`) — currently omitted from the query string to avoid `Pageable` `PropertyReferenceException` on backends that map `sort` directly to entity properties.
- **Response fields on `EventResponse`:**
  - Ensure `APPROVED` events for both `sourceType=ADMIN` and `sourceType=USER` are returned by `GET /api/events`, while `PENDING_REVIEW` and `REJECTED` remain excluded.
  - For `ADMIN` events, omit or anonymize personal admin account details (`createdByUserName`, `creator`) or return `"My Amigo"` as `organizerName`.
  - Ensure `GET /api/events/{id}/participants` excludes `ADMIN` accounts.

---

## 4. Event URL Extraction (`POST /api/event-import`)

- **Current state:** `artifacts/api-server/src/routes/eventImport.ts` extracts `title`, `description`, `venueName`, `address`, `latitude`, `longitude`, `category`, `tags`, `startTime`, `endTime`, `officialUrl`, and `ticketUrl`.
- **Required additions:** Extract `posterUrl` (e.g., `og:image` / JSON-LD `image`), `organizerName` (JSON-LD `organizer.name`), and `budget` (JSON-LD `offers.price`), when present on the target event page.

---

## 5. Notifications & Requests Center (`/notifications` & Notification Bell)

### Endpoints Needed
- **`POST /api/notifications/read-all`**
  - **Current state:** Only `PATCH /api/notifications/{notificationId}` exists; the frontend currently issues parallel `PATCH` calls per unread notification.
  - **Required:** Bulk mark-all-as-read endpoint returning updated count or `204 No Content`.
- **`DELETE /api/notifications`** and **`DELETE /api/notifications/{notificationId}`**
  - **Current state:** No endpoint exists to clear all or dismiss individual notifications.
  - **Required:** Allow users to clear/dismiss notifications.
- **Real-time delivery (`GET /api/notifications/stream` SSE or `/ws/notifications` WebSocket)**
  - **Current state:** Frontend polls `GET /api/notifications` and `GET /api/buddies` every 30s via React Query.
  - **Required:** Push notification events in real time so unread badges update immediately.

### DTO & Trigger Requirements
- **Enriched `Notification` DTO:**
  ```json
  {
    "id": "string",
    "type": "BUDDY_REQUEST | BUDDY_ACCEPTED | BUDDY_REJECTED | EVENT_JOIN_REQUEST | EVENT_JOIN_ACCEPTED | EVENT_UPDATED | EVENT_CANCELLED | NEW_MESSAGE | CONNECTION_ACTIVITY | SYSTEM",
    "category": "string",
    "message": "string",
    "createdAt": "ISO-8601 string",
    "isRead": false,
    "personId": "string | null",
    "actorName": "string | null",
    "actorUserName": "string | null",
    "actorAvatarUrl": "string | null",
    "eventId": "string | null",
    "requestId": "string | null",
    "chatId": "string | null"
  }
  ```
- **Required Notification Triggers:**
  1. Someone sends a buddy/connection request (`BUDDY_REQUEST`).
  2. Buddy/connection request is accepted or rejected (`BUDDY_ACCEPTED`, `BUDDY_REJECTED`).
  3. Someone requests to join a user-hosted event (`EVENT_JOIN_REQUEST`).
  4. Event host accepts/rejects an event join request (`EVENT_JOIN_ACCEPTED`).
  5. New chat message received (`NEW_MESSAGE`).
  6. Event updated or cancelled (`EVENT_UPDATED`, `EVENT_CANCELLED`).
  7. New connection activity (`CONNECTION_ACTIVITY`).

---

## 6. Public Profile & Connection Management (Spring Boot Backend)

- **`GET /api/users/{username}/profile`**
  - **Required authorization:** Allow any authenticated (or public) caller to view another user's public profile without requiring ownership (fix `403 Forbidden` when viewing non-owner profiles), while never returning private fields (`email`, `password`, `dateOfBirth`, `phone`, `role`) or `ADMIN` accounts.
  - **Response fields:** `id`, `userName`, `firstName`, `lastName`, `bio`, `profileImageUrl`, `city`, `interests`, `emailVerified`, `faceVerified`, and optionally `amigosCount`.
- **`GET /api/users/{username}/connections`**
  - **Current state:** Only the logged-in user's own connections are returned in `GET /api/buddies`.
  - **Required:** Return publicly visible connections (`Person[]`) for displaying the **Amigos** tab on `/profile/:username`.
- **`DELETE /api/connections/{personId}`**
  - **Current state:** Frontend currently calls `respondToConnection(personId, { action: "ignore" })` when removing an Amigo.
  - **Required:** Dedicated endpoint to remove an existing Amigo connection cleanly.

---

## 7. Travel Memories Gallery (`memoryApi`)

- **`GET /api/users/{username}/memories`**
  - **Auth:** Publicly readable (no login required to view public travel memories).
  - **Response:** Array (or `{ data / memories }` wrapper) of `TravelMemory` (`id`, `imageUrl`, `caption`, `location`, `eventName`, `eventDate`, `createdAt`, `userId`, `userName`).
- **`POST /api/memories`**
  - **Auth:** Authenticated user only.
  - **Request:** `multipart/form-data` (`file`, optional `caption`, `location`, `eventName`, `eventDate`). Uploads image (e.g., to Cloudinary) and persists the memory record.
- **`PATCH /api/memories/{memoryId}`** & **`DELETE /api/memories/{memoryId}`**
  - **Auth:** Profile owner only (`403 Forbidden` for non-owners).
