# Ektaa API – Integration Guide (MVP)

**Updated:** 2025-11-21 11:45 UTC

**Base URL:** `http://localhost:8080/api/v1`  
**Auth:** Bearer JWT in `Authorization: Bearer <token>`

---

## Environment Variables (Postman)

```text
baseUrl = http://localhost:8080/api/v1

studentEmail, studentPass
counselorEmail, counselorPass
adminEmail, adminPass

studentToken, counselorToken, adminToken

counselorId, studentId, serviceId, bookingId, docId, reviewId, notificationId
```

> Google OAuth / Calendar client credentials are configured on the **backend** only, not as Postman variables.

---

## Personas & High-Level Flows

- **Student:** browse services → find slot → book → **Google Meet link** → chat → share docs → review  
- **Counselor:** register → complete profile → upload docs → submit → **admin approves counselor** → create services (auto-approved & active) → set availability → **connect Google Calendar** → receive bookings → Meet → chat → feedback  
- **Admin:** verify counselors, emergency service moderation, view users/bookings/payments, receive **meeting-created notifications**

> **Key behavior:** Once a counselor is **approved**, any service they create is **immediately `status="approved"` & `isActive=true`** (no per-service approval). Unapproved counselors’ services stay hidden (`pending`, `isActive=false`).

> **Key behavior (Meet):** If a counselor has connected their **Google Calendar** via OAuth, bookings will automatically create a **Google Calendar event + Google Meet link** under that counselor’s account.

---

## 1) Auth

| Purpose | Method & Path | Payload (req) | Notes |
|---|---|---|---|
| Register | `POST /auth/register` | `{ "role": "student\|counselor", "email", "password", "firstName", "lastName" }` | For admin, seed or dev-only register path |
| Login | `POST /auth/login` | `{ "email","password" }` | Returns `accessToken`, `refreshToken` |
| Refresh | `POST /auth/refresh` | `{ "refreshToken" }` | Rotate session |
| Logout | `POST /auth/logout` | — | Invalidate refresh |
| Verify email (MVP dev) | `POST /auth/verify/resend` / `GET /auth/verify/:token` | — | Optional in dev |

---

## 2) Users (Me + Admin)

| Purpose | Method & Path | Payload (req) | Who |
|---|---|---|---|
| Get me | `GET /users/me` | — | Any logged in |
| Update personal | `PATCH /users/me/personal` | `{ fullName?, phone?, address? }` | Student/Counselor |
| Update student academic | `PATCH /users/me/academic` | `{ gradeLevel?, gpa?, apIbCourses?, satActScores?, ... }` | Student |
| Update student profile | `PATCH /users/me/profile` | `{ topColleges?, extracurriculars?, intendedMajor?, academicInterests? }` | Student |
| Update counselor profile | `PATCH /users/me/counselor` | `{ degree, subjects[], hourlyRate, bio, certifications?, topPlacedColleges?, specializedServices? }` | Counselor |
| Payment method | `PATCH /users/me/payment-method` | `{ provider: "stripe"\|"paypal" }` | Any |
| Change password | `POST /users/me/change-password` | `{ currentPassword, newPassword, confirmPassword }` | Any |
| Admin list users | `GET /users?role=counselor&page&limit&q` | — | Admin |

---

## 3) Counselor Verification (gate for service auto-approval)

| Purpose | Method & Path | Payload (req) | Notes |
|---|---|---|---|
| Get my verification | `GET /counselors/me/verification` | — | Counselor |
| Add verification doc | `POST /counselors/me/verification/docs` | `{ kind, name, url }` | Adds/updates doc |
| Remove doc | `DELETE /counselors/me/verification/docs` | `{ url }` | By URL |
| Submit for review | `POST /counselors/me/verification/submit` | `{}` | Moves to `pending` |
| Admin list counselors | `GET /admin/counselors?status=pending\|approved\|rejected&page&limit&q` | — | Admin |
| Admin get counselor | `GET /admin/counselors/:id` | — | Admin |
| Admin verify | `PATCH /admin/counselors/:id/verify` | `{ "action":"approve"\|"reject", "reason"? }` | Sets `verification.status` |

> After **approve**, counselor’s **new/updated services** auto-set to `status="approved"`; counselor can toggle `isActive`.

---

## 4) Services (Catalog)

### Public (approved + active only)

| Purpose | Method & Path | Query / Payload | Notes |
|---|---|---|---|
| List services | `GET /services` | `?q&category&counselorId&minRating&minPrice&maxPrice&location&sort&page&limit` | Full-text + sort (price/rating/new) |
| Service detail | `GET /services/:id` | — | Only if approved+active |

### Counselor (dashboard)

| Purpose | Method & Path | Payload (req) | Behavior |
|---|---|---|---|
| List mine | `GET /services/me/mine?page&limit` | — | All my services |
| Create | `POST /services` | `{ title, category, description?, basePrice, durationMin?, location? }` | If counselor **approved** → `approved + active`; else `pending + inactive` |
| Update | `PATCH /services/:id` | same fields + `isActive?` | Approved counselor keeps `approved`; can toggle visibility |
| Delete | `DELETE /services/:id` | — | Soft/hard depending on implementation |

### Admin (emergency moderation)

`PATCH /services/:id/approve` → `{ isActive?, status? }` (optional pathway)

---

## 5) Availability (Counselor)

| Purpose | Method & Path | Payload (req) | Notes |
|---|---|---|---|
| Upsert weekly | `PUT /availability/me` | `{ slotSizeMin, weekly:[{ day(0-6), from:"HH:mm", to:"HH:mm" }] }` | Overlap validation on write |
| Get counselor availability | `GET /availability/:counselorId` | — | For public/booking search |

---

## 6) Bookings, Payments (escrow hold), Google Meet

> Zoom fields still exist in the model for backward compatibility, but the **primary integration** is **Google Calendar + Google Meet** with **per-counselor OAuth**.

| Purpose | Method & Path | Payload / Query | Notes |
|---|---|---|---|
| Find slots | `GET /bookings/slots?counselorId&from&to&duration` | — | Merged availability − existing bookings |
| Create booking | `POST /bookings` | `{ studentId, counselorId, serviceId, start, end, timezone }` | Creates payment intent `requires_capture`, `status="confirmed"`. If counselor’s Google Calendar is connected, creates Meet link in background. |
| List my bookings | `GET /bookings/me` | — | Student/Counselor |
| Booking detail | `GET /bookings/:id` | — | Includes `meetingProvider` & `meetingJoinUrl` if present |
| Recreate Meet link | `POST /bookings/:id/meet/recreate` | — | Re-creates Google Calendar event + Meet using counselor OAuth |
| Complete (capture) | `POST /bookings/:id/complete` | — | Captures payment; marks completed |
| Cancel (refund policy) | `POST /bookings/:id/cancel` | — | Applies % refund per window |

### Payment state (Stripe-like)

- On create: `payment.status="requires_capture"`, booking `status="confirmed"`  
- On complete: capture → `payment.status="succeeded"`, booking `status="completed"`

### Booking meet fields

```jsonc
{
  "meetingProvider": "google_meet" | "none",
  "meetingJoinUrl": "https://meet.google.com/...",
  "meetingEventId": "google-event-id",
  "calendarOrganizerEmail": "counselor@gmail.com"
}
```

### Auto Meet creation in `POST /bookings`

When `POST /bookings` succeeds:

1. Booking is created:

   ```json
   {
     "status": "confirmed",
     "payment": { "status": "requires_capture", ... },
     "meetingProvider": "none",
     "meetingJoinUrl": null
   }
   ```

2. In a **background microtask**, the backend:

   - Loads **student** and **counselor**.
   - Checks counselor’s `googleCalendar` connection.
   - If counselor is **connected**:
     - Calls `createMeetEventForCounselor({ counselorId, topic, startTimeISO, durationMin, timezone, attendees })`.
     - Creates Google Calendar event with Meet link.
     - Updates booking:

       ```json
       {
         "meetingProvider": "google_meet",
         "meetingJoinUrl": "https://meet.google.com/...",
         "meetingEventId": "event-id",
         "calendarOrganizerEmail": "counselor@gmail.com"
       }
       ```

     - Emits events:
       - `BOOKING_CONFIRMED` → emails + in-app notifications.
       - `MEETING_CREATED` → in-app notifications (admin + users).

   - If counselor is **not connected**:
     - Booking stays valid.
     - No Meet link is added.
     - Frontend can show “Connect your Google Calendar to auto-generate Meet links”.

### Recreate Meet for an existing booking

```http
POST /bookings/:id/meet/recreate
Authorization: Bearer <student|counselor|admin token>
```

- Authorization:
  - Booking student
  - Booking counselor
  - Admin

- If counselor **has not** connected Google Calendar:

  ```json
  {
    "error": "COUNSELOR_CALENDAR_NOT_CONNECTED",
    "message": "Counselor has not connected their Google Calendar. Please connect it from the dashboard."
  }
  ```

- If connected:

  ```json
  {
    "booking": {
      "_id": "...",
      "meetingProvider": "google_meet",
      "meetingJoinUrl": "https://meet.google.com/...",
      "meetingEventId": "event-id",
      "calendarOrganizerEmail": "counselor@gmail.com",
      ...
    },
    "meeting": {
      "id": "event-id",
      "join_url": "https://meet.google.com/...",
      "htmlLink": "https://calendar.google.com/calendar/u/0/r/eventedit/...",
      "start_time": "2025-11-03T11:00:00.000Z",
      "end_time": "2025-11-03T12:00:00.000Z",
      "organizer": "counselor@gmail.com"
    }
  }
  ```

---

## 7) Messaging (Post-hire)

| Purpose | Method & Path | Payload | Who |
|---|---|---|---|
| Send | `POST /bookings/:id/messages` | `{ text }` | Student/Counselor of that booking |
| List | `GET /bookings/:id/messages?limit&before?` | — | Paginated |
| Unread count | `GET /bookings/:id/messages/unread-count` | — | Badge |
| Mark read | `POST /bookings/:id/messages/read` | `{}` | Marks mine as read |

---

## 8) Document Sharing

| Purpose | Method & Path | Payload | Notes |
|---|---|---|---|
| Share link | `POST /bookings/:id/docs/share` | `{ url, title }` | Student → one counselor at a time |
| List docs | `GET /bookings/:id/docs` | — | Both participants |
| Feedback | `POST /bookings/:id/docs/:docId/feedback` | `{ note, annotatedUrl? }` | Counselor |
| Unshare | `POST /bookings/:id/docs/:docId/unshare` | `{}` | Student |
| My docs | `GET /docs/me?page&limit` | — | Student dashboard |

---

## 9) Reviews & Ratings

| Purpose | Method & Path | Payload | Who |
|---|---|---|---|
| Create | `POST /bookings/:id/reviews` | `{ rating(1-5), comment?, anonymous? }` | Student after completion |
| Get mine | `GET /bookings/:id/reviews/me` | — | Student |
| Update | `PATCH /bookings/:id/reviews/:reviewId` | `{ rating?, comment? }` | Student |
| Delete | `DELETE /bookings/:id/reviews/:reviewId` | — | Student/Admin |
| Public lists | `GET /reviews/service/:serviceId` / `GET /reviews/counselor/:counselorId` | `?page&limit` | Aggregates maintained |

---

## 10) Public Counselors Directory (only approved)

| Purpose | Method & Path | Query | Notes |
|---|---|---|---|
| List counselors | `GET /public/counselors` | `?q&ratingMin&hrMin&hrMax&subject&country&state&city&sort&page&limit` | Arrays like `subjects` matched by regex; only `verification.status="approved"` |
| Counselor detail | `GET /public/counselors/:id` | — | Plus top services (approved+active) |

---

## 11) Google Calendar OAuth (Per-Counselor) & Meet

### 11.1 Connect Google Calendar (start OAuth)

```http
GET /google/calendar/connect
Authorization: Bearer <counselorToken>
```

**Optional query param:**

- `redirect`: frontend URL to redirect back to after success  
  e.g. `https://app.ektaa.com/settings/integrations`

**Response:**

```json
{
  "url": "https://accounts.google.com/o/oauth2/v2/auth?client_id=..."
}
```

Frontend should **redirect the browser** to this `url`.

### 11.2 OAuth callback (Google → backend)

```http
GET /google/calendar/callback?code=...&state=...
```

- Called by Google after user grants permission.
- Backend decodes `state` (contains `userId`), exchanges `code` for tokens, and stores on that user:

  ```json
  "googleCalendar": {
    "connected": true,
    "provider": "google",
    "email": "counselor@gmail.com",
    "refreshToken": "ya29....",
    "scopes": ["https://www.googleapis.com/auth/calendar"],
    "connectedAt": "2025-11-20T10:00:00.000Z"
  }
  ```

- Then backend redirects browser to the frontend `redirect` URL.

> In Postman, you usually test this **manually** in the browser. To verify that connection worked via API, call `GET /users/me` (as counselor) and check `googleCalendar.connected === true`.

---

## 12) In-App Notifications API

Notifications are stored per user and triggered by events (via event bus):

- `booking.confirmed`
- `booking.canceled`
- `payment.captured`
- `meeting.created`
- `document.shared`
- `document.feedback`
- `review.posted`
- …

### 12.1 Notification shape (example)

```json
{
  "_id": "691eec89171b6738d61e9a08",
  "userId": "690067618df722342e33048b",
  "type": "booking.confirmed",
  "title": "Booking confirmed",
  "message": "Your counseling session has been confirmed.",
  "data": {
    "bookingId": "691eec82171b6738d61e99fa",
    "start": "2025-11-03T10:00:00.000Z",
    "meetingJoinUrl": "https://meet.google.com/biv-rrtc-ddc"
  },
  "read": false,
  "createdAt": "2025-11-20T10:25:13.078Z",
  "updatedAt": "2025-11-20T10:25:13.078Z"
}
```

### 12.2 List current user notifications

```http
GET /notifications
Authorization: Bearer <token>
```

**Query params:**

- `limit` (optional, default `20`)
- `before` (optional, use last `_id` from previous page for cursor-style pagination)
- `read` (optional: `"true"` or `"false"`)

**Response:**

```json
{
  "items": [ /* notifications for this user */ ],
  "nextCursor": "691eec89171b6738d61e9a08" // or null
}
```

### 12.3 Mark single notification as read

```http
PATCH /notifications/:id/read
Authorization: Bearer <token>
```

Example:

```http
PATCH /notifications/691eec89171b6738d61e9a08/read
```

Response:

```json
{
  "item": {
    "_id": "691eec89171b6738d61e9a08",
    "read": true,
    "readAt": "2025-11-20T10:30:00.000Z",
    ...
  }
}
```

If the notification does **not** belong to current user → `404 NOT_FOUND`.

### 12.4 Mark all as read

```http
PATCH /notifications/read-all
Authorization: Bearer <token>
```

Response:

```json
{ "ok": true }
```

### 12.5 Who sees what

- **Students**  
  See `booking.confirmed`, `booking.canceled`, `document.feedback`, relevant `meeting.created`, etc. for **their** bookings.

- **Counselors**  
  See `booking.confirmed`, `booking.canceled`, `review.posted`, `document.shared`, `meeting.created` for **their** bookings.

- **Admins**  
  See `meeting.created` and can receive additional admin-only notifications you emit.

---

## A) Main User Journey (Student booking a session with Meet)

```mermaid
sequenceDiagram
  autonumber
  actor S as Student (Web)
  participant API as Ektaa API
  participant SV as Services
  participant AV as Availability
  participant BK as Bookings/Payments
  participant GC as Google Calendar/Meet

  S->>API: GET /services?q=...
  API->>SV: listPublic()
  SV-->>API: services (approved+active)
  API-->>S: services list

  S->>API: GET /availability/:counselorId
  API->>AV: getAvailability()
  AV-->>API: weekly slots

  S->>API: GET /bookings/slots?counselorId&from&to&duration
  API->>BK: generateSlots() - overlaps excluded
  BK-->>API: free slots
  API-->>S: free slots

  S->>API: POST /bookings { serviceId, start, end, ... }
  API->>BK: createBooking() -> createEscrowIntent(requires_capture)
  BK-->>API: booking { status: confirmed, payment: requires_capture }
  API-->>S: booking + clientSecret

  Note over API,GC: (Background) createMeetEventForCounselor()
  API->>GC: create calendar event + Meet link
  GC-->>API: join_url, eventId, organizer

  Note over API: Update booking.meetingJoinUrl & send emails + notifications

  S->>API: POST /bookings/:id/messages { text }
  API-->>S: 201

  S->>API: POST /bookings/:id/docs/share { url, title }
  API-->>S: 201

  Note over API,BK: After session, counselor completes
  S-->>API: (Session happens on Google Meet)
  API->>BK: POST /bookings/:id/complete -> capture()
  BK-->>API: payment succeeded
  API-->>S: booking completed

  S->>API: POST /bookings/:id/reviews { rating, comment? }
  API-->>S: 201
```

---

## B) Counselor Service Publishing Logic

```mermaid
flowchart TD
  A[Counselor creates/updates Service] --> B{Is counselor verification.status = "approved" ?}
  B -- Yes --> C[Set status="approved"]
  C --> D{isActive in payload?}
  D -- provided --> E[Set isActive to payload value]
  D -- not provided --> F[Keep existing isActive (default true on create)]
  E --> G[Save Service]
  F --> G[Save Service]

  B -- No --> H[Force status="pending"]
  H --> I[Force isActive=false]
  I --> G[Save Service]
```

---

## Minimal Sample Payloads

**Create Service (approved counselor → live immediately)**

```json
POST /services
{
  "title": "US College Strategy Session",
  "category": "application_assistance",
  "description": "Target list + timeline",
  "basePrice": 120,
  "durationMin": 60
}
```

**Search Services (public)**

```http
GET /services?q=strategy&category=application_assistance&minPrice=50&maxPrice=200&sort=-rating&page=1&limit=12
```

**Create Booking**

```json
POST /bookings
{
  "studentId": "<studentId>",
  "counselorId": "<counselorId>",
  "serviceId": "<serviceId>",
  "start": "2025-11-06T09:00:00Z",
  "end":   "2025-11-06T10:00:00Z",
  "timezone": "UTC"
}
```

**Recreate Meet for Booking**

```http
POST /bookings/:id/meet/recreate
Authorization: Bearer <studentOrCounselorOrAdminToken>
```

---

## Success/Error Shape (typical)

```json
// Success
{ "items": [...], "total": 42, "page": 1, "limit": 12 }

// Detail
{ "_id": "...", "title": "...", "...": "..." }

// Error
{ "error": "BAD_REQUEST", "message": "Invalid ..." }
```

---

## Notes for Frontend

- Always pass JWT with `Authorization: Bearer <token>`.
- Student and Counselor dashboards call `/bookings/me` for their own history.
- **Meet info**:
  - Use `booking.meetingProvider` + `booking.meetingJoinUrl`.
  - If `meetingProvider === "none"`, show hint like “Waiting for counselor to connect Google Calendar or recreate meeting”.
- To display notifications:
  - Use `GET /notifications` for the logged-in user.
  - Use `PATCH /notifications/:id/read` or `PATCH /notifications/read-all` for badges.
- For public Counselor directory, results only include **approved** counselors.
- Services list is indexed on `status`, `isActive`, `category`, `price`, `rating`, and text search; always use server-side pagination (`page`, `limit`).

---

**End of document.**
