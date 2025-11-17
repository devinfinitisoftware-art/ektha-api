# Ektaa API – Integration Guide (MVP)

**Updated:** 2025-11-06 17:41 UTC

**Base URL:** `http://localhost:8080/api/v1`  
**Auth:** Bearer JWT in `Authorization: Bearer <token>`

---

## Environment Variables (Postman)
```
baseUrl = http://localhost:8080/api/v1
studentEmail, studentPass
counselorEmail, counselorPass
adminEmail, adminPass
studentToken, counselorToken, adminToken
counselorId, studentId, serviceId, bookingId, docId, reviewId
```

---

## Personas & High-Level Flows

- **Student:** browse services → find slot → book → Zoom → chat → share docs → review  
- **Counselor:** register → complete profile → upload docs → submit → **admin approves counselor** → create services (auto-approved & active) → set availability → receive bookings → Zoom → chat → feedback  
- **Admin:** verify counselors, emergency service moderation, view users/bookings/payments

> **Key behavior:** Once a counselor is **approved**, any service they create is **immediately `status="approved"` & `isActive=true`** (no per-service approval). Unapproved counselors’ services stay hidden (`pending`, `isActive=false`).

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

**Public (approved + active only)**

| Purpose | Method & Path | Query / Payload | Notes |
|---|---|---|---|
| List services | `GET /services` | `?q&category&counselorId&minRating&minPrice&maxPrice&location&sort&page&limit` | Full-text + sort (price/rating/new) |
| Service detail | `GET /services/:id` | — | Only if approved+active |

**Counselor (dashboard)**

| Purpose | Method & Path | Payload (req) | Behavior |
|---|---|---|---|
| List mine | `GET /services/me/mine?page&limit` | — | All my services |
| Create | `POST /services` | `{ title, category, description?, basePrice, durationMin?, location? }` | If counselor **approved** → `approved + active`; else `pending + inactive` |
| Update | `PATCH /services/:id` | same fields + `isActive?` | Approved counselor keeps `approved`; can toggle visibility |
| Delete | `DELETE /services/:id` | — | Soft/hard depending on implementation |

**Admin (emergency moderation)**  
`PATCH /services/:id/approve` → `{ isActive?, status? }` (optional pathway)

---

## 5) Availability (Counselor)

| Purpose | Method & Path | Payload (req) | Notes |
|---|---|---|---|
| Upsert weekly | `PUT /availability/me` | `{ slotSizeMin, weekly:[{ day(0-6), from:"HH:mm", to:"HH:mm" }] }` | Overlap validation on write |
| Get counselor availability | `GET /availability/:counselorId` | — | For public/booking search |

---

## 6) Bookings, Payments (escrow hold), Zoom

| Purpose | Method & Path | Payload / Query | Notes |
|---|---|---|---|
| Find slots | `GET /bookings/slots?counselorId&from&to&duration` | — | Merged availability − existing bookings |
| Create booking | `POST /bookings` | `{ studentId, counselorId, serviceId, start, end, timezone }` | Creates payment intent `requires_capture`, `status="confirmed"` |
| List my bookings | `GET /bookings/me` | — | Student/Counselor |
| Booking detail | `GET /bookings/:id` | — | Includes zoom urls if present |
| Recreate Zoom (if needed) | `POST /bookings/:id/zoom/recreate` | `{ hostEmail? }` | Populates `zoomJoinUrl/startUrl`; falls back to noop if scopes missing |
| Complete (capture) | `POST /bookings/:id/complete` | — | Captures payment; marks completed |
| Cancel (refund policy) | `POST /bookings/:id/cancel` | — | Applies % refund per window |

**Payment state (Stripe-like):**
- On create: `payment.status="requires_capture"`, booking `status="confirmed"`  
- On complete: capture → `payment.status="succeeded"`, booking `status="completed"`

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

## A) Main User Journey (Student booking a session)

```mermaid
sequenceDiagram
  autonumber
  actor S as Student (Web)
  participant API as Ektaa API
  participant SV as Services
  participant AV as Availability
  participant BK as Bookings/Payments
  participant ZM as Zoom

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

  Note over API,ZM: (Auto) create Zoom or POST /bookings/:id/zoom/recreate
  API->>ZM: create meeting
  ZM-->>API: join_url, start_url
  API-->>S: booking detail (with zoomJoinUrl)

  S->>API: POST /bookings/:id/messages { text }
  API-->>S: 201

  S->>API: POST /bookings/:id/docs/share { url, title }
  API-->>S: 201

  Note over API,BK: After session, counselor completes
  S-->>API: (Session happens on Zoom)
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
```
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
- If Zoom returns noop links, backend still returns placeholders; display a warning and allow admin to fix scopes later.
- For public Counselor directory, results only include **approved** counselors.
- Services list is fast due to indexes (`status/isActive/category/price/rating` + text index). Prefer server pagination (`page`, `limit`).

---

**End of document.**
