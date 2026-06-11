# Chat Backend — Project Documentation

## Overview

Real-time chat API built with Express, PostgreSQL, and Socket.io. Features include JWT auth (with refresh tokens), 1-1 and group chats, messages with optional file attachments, presence (online/offline, last seen), in-app and push notifications (FCM), and admin actions.

## Stack

- **Runtime:** Node.js
- **Framework:** Express
- **Database:** PostgreSQL
- **Real-time:** Socket.io (same server as HTTP)
- **Auth:** JWT (access + refresh)
- **Uploads:** Multer (local disk)
- **Push:** Firebase Cloud Messaging (optional)
- **Email:** Nodemailer (OTP, password reset)

## Project Structure

```
├── config/          # Logger, Firebase, app config
├── controllers/     # HTTP request handlers (thin; delegate to services)
├── database/
│   ├── queries/     # SQL per entity (users, chats, messages, etc.)
│   ├── pool.js      # PostgreSQL connection pool
│   └── helpers.js   # Row/column naming (snake_case → camelCase)
├── middleware/      # auth, roles, upload (multer), errorHandler
├── routes/         # Express routers per domain (auth, users, chats, …)
├── services/       # Business logic (auth, chat, message, file, presence, socket, notification)
├── utils/           # Validation helpers, responses, ServiceError
├── validators/      # Joi schemas per domain
├── index.js         # App entry: Express + HTTP server + Socket.io
└── docs/            # Project and frontend documentation
```

## Environment Variables

| Variable | Description |
|----------|-------------|
| `PORT` | HTTP server port (default 3000) |
| `NODE_ENV` | `development` / `production` |
| `LOG_LEVEL` | Log level (default `info`) |
| `CORS_ORIGIN` | Allowed origin for Socket.io CORS (default `*`) |
| `JWT_SECRET_KEY` | Secret for access tokens (required) |
| `JWT_REFRESH_SECRET_KEY` | Secret for refresh tokens (falls back to JWT_SECRET_KEY) |
| `PGUSER` / `DB_USER` | PostgreSQL user (default `postgres`) |
| `PGHOST` / `DB_HOST` | PostgreSQL host (default `localhost`) |
| `PGDATABASE` / `DB_NAME` | Database name (default `chat_db`) |
| `PGPASSWORD` / `DB_PASSWORD` | Database password |
| `PGPORT` / `DB_PORT` | Database port (default 5432) |
| `EMAIL_USER` | SMTP user for OTP / reset emails |
| `EMAIL_PASSWORD` | SMTP password (e.g. app password) |
| `EMAIL_HOST` | SMTP host |
| `EMAIL_PORT` | SMTP port |
| `EMAIL_SECURE` | Set to `true` for TLS |
| `EMAIL_FROM` | From address (optional) |
| `UPLOAD_DIR` | Directory for file uploads (default `./uploads`) |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | Path to Firebase service account JSON (optional, for FCM) |

## Running the Project

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env` and set variables (see above).
3. Ensure PostgreSQL is running and run migrations (if applicable).
4. Start the server: `node index.js` or `npm start`.

The server listens on `PORT` and serves both HTTP API and Socket.io on the same host/port.

## API Base

All REST routes are under the `/api` prefix:

| Prefix | Purpose |
|--------|---------|
| `/api/auth` | Register, login, verify email, reset password, tokens |
| `/api/users` | Current user, profile, FCM token; admin: user CRUD |
| `/api/chats` | Chats (1-1 by phone, group), members, leave |
| `/api/messages` | Send, list by chat, edit, delete, read, unread count |
| `/api/files` | Upload, get metadata, delete |
| `/api/presence` | Online/offline, online users, last seen |
| `/api/notifications` | List, mark read, clear |
| `/api/admin` | Stats, ban/unban, delete message, send notification |

## Authentication

- **Access token:** Send on every protected request as `Authorization: Bearer <token>` or header `x-auth-token`.
- **Verification:** JWT is verified with `JWT_SECRET_KEY`; user is loaded from DB to enforce ban/role.
- **Request user:** `req.user` contains `_id`, `email`, `role`, `isBanned`.
- **Refresh flow:** POST `/api/auth/refresh-token` with body `{ refreshToken }`; response includes new `accessToken` and `refreshToken`.

## Error Responses

All errors return JSON:

```json
{ "message": "Error description" }
```

- **401** — Missing, invalid, or expired token; or user not found / invalid.
- **403** — Forbidden (e.g. not a chat member, not admin, banned).
- **404** — Resource not found.
- **400** — Validation or business rule error.
- **500** — Unexpected server error.

## Socket.io

- **Same server:** Socket.io is attached to the same HTTP server as Express (no separate port).
- **Auth:** Client must send the JWT in the handshake: `auth: { token: accessToken }` or query `token`.
- **Rooms:** Each socket is joined to `user:<userId>` and `presence`. Client can emit `join_chat` / `leave_chat` with `chatId` to join/leave `chat:<chatId>`.
- **Presence:** Server broadcasts `user_status` to the `presence` room when a user goes online/offline.

For full endpoint and integration details, see [FRONTEND_INTEGRATION.md](FRONTEND_INTEGRATION.md). For role and permission details, see [ROLES.md](ROLES.md).
