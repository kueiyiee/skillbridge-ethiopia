# Unified platform communication

SKILLBRIDGE provides one communication workspace at `/api/communication`, shared by the Job Seeker, Employer, and Administrator dashboards.

## Message types

- **Direct messages** are private one-to-one messages. A message is stored once and a recipient receipt tracks delivery/read state.
- **Announcements** are role-scoped notices. Each eligible account receives an individual receipt, so unread state is account-specific.
- Existing application conversations under `/api/messages` remain in place for recruitment events such as interview invitations and assessment requests.

## Contact and broadcast policy

| Sender | Direct-message recipients | Announcement audience |
| --- | --- | --- |
| Administrator | Any active, non-archived account | All active accounts, all Job Seekers, or all Employers |
| Verified Employer | Candidates with an eligible application to that employer; administrators | All eligible applicants connected to that employer |
| Job Seeker | Employers connected to their applications; administrators | No broadcast permission |

Employer-to-candidate access is constrained to an approved employer profile and an eligible application relationship. Employer announcements are scoped to that employer's applicants and cannot reach another employer's candidates. Job Seekers cannot broadcast to the platform.

## Live delivery

The authenticated `GET /api/communication/events` endpoint uses Server-Sent Events and sends a lightweight inbox-refresh signal every five seconds. The browser then reloads authorised inbox data over the authenticated same-origin API. Message content is not embedded in the event stream. This design works across multiple API instances because messages and receipts are read from shared MySQL storage; it does not rely on process-local pub/sub state.

## API

- `GET /api/communication/contacts?q=` — contacts the current account is allowed to message.
- `GET /api/communication/inbox` — direct threads, announcements, and unread count.
- `GET /api/communication/direct/:userId` — a private direct conversation.
- `POST /api/communication/direct` — send a private message.
- `POST /api/communication/announcements` — send an authorised announcement.
- `PATCH /api/communication/announcements/:messageId/read` — mark an announcement read.
- `GET /api/communication/events` — authenticated SSE refresh stream.

All endpoints require the normal authenticated session cookie. Direct messages and announcements are rate-limited using the shared MySQL rate-limit store.

## Database deployment

Apply migration `20261129000100_unified_communications` through the normal migration runner before enabling this feature in an environment:

```bash
npm run db:migrate
```

Do not run this migration against an older MariaDB instance that does not meet the project's documented MySQL compatibility requirement. Back up the database first and verify compatibility in a disposable test database.
