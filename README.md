# Ektaa API — Meetings via Google Meet

This API now uses Google Meet (via Google Calendar API) as the only meeting provider. All Zoom integration has been removed.

## Setup

- Create a Google Cloud project and a Service Account.
- Grant domain-wide delegation to the Service Account for the Calendar scope `https://www.googleapis.com/auth/calendar`.
- In your Workspace Admin Console, allow the Service Account to impersonate a user (organizer mailbox) and note their email.
- Configure the env vars in `.env` (see `.env.example`):
  - `GOOGLE_SA_EMAIL`
  - `GOOGLE_SA_PRIVATE_KEY` (with `\n` escapes)
  - `GOOGLE_WORKSPACE_IMPERSONATE`

If Google env is not configured in dev, a placeholder Meet link is generated so flows remain testable.

## Routes

- Recreate/attach Meet: `POST /v1/bookings/:id/meet/recreate`
- The deprecated Zoom route `/zoom/recreate` has been removed.

## Data model

Bookings expose generic meeting fields:
- `meetingProvider` = `google_meet` | `none`
- `meetingJoinUrl`
- `meetingEventId`
- `calendarOrganizerEmail`

Legacy fields `zoomJoinUrl`/`zoomStartUrl` may remain in data but are no longer written.

## Migration

Run the backfill to populate generic fields from old Zoom data:

```
node scripts/migrations/2025-11-MeetBackfill.js
```

## Tests

Run tests with:

```
npm test
```