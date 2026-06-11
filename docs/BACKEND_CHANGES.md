# Backend Pre-Deploy Changes

> Applied before first production deployment.
> All changes are backwards-compatible with the existing DB schema and API surface.

---

## 1. Security: Token Leak Removed

**File:** `index.js`

Removed a debug middleware that was printing every request's headers to the console — including `Authorization: Bearer <token>` on every single request.

```js
// REMOVED
app.use((req, res, next) => {
    console.log(req.headers);
    next();
});
```

---

## 2. CORS — Centralized & Secured

**Files:** `config/cors.js` *(new)*, `index.js`, `services/socket.service.js`

Previously:
- Express HTTP routes had **no CORS headers at all** — browser clients would be blocked
- Socket.io defaulted to `origin: '*'` (accept connections from any domain)
- Config was duplicated and inconsistent

Now:
- Single source of truth in `config/cors.js`
- Both Express and Socket.io import the same `corsOptions`
- Reads `CORS_ORIGIN` from `.env` (comma-separated list supported)
- Logs a warning at startup if `CORS_ORIGIN` is not set
- `credentials: true` is automatically disabled when `CORS_ORIGIN=*`

**You must add to your production `.env`:**
```
CORS_ORIGIN=https://your-frontend-domain.com
```

---

## 3. Body Size Limit

**File:** `index.js`

Added a 10 KB limit to `express.json` and `urlencoded` parsers. Prevents oversized payloads from reaching the application layer.

```js
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true, limit: '10kb' }));
```

---

## 4. Health Check Endpoint

**File:** `index.js`

Added `GET /health` for deployment platforms (Render, Railway, AWS ELB, etc.) that require a liveness check.

```
GET /health → 200 { "status": "ok" }
```

---

## 5. DB Password — Hardcoded Fallback Removed

**File:** `database/pool.js`

Removed the hardcoded `'123456'` password fallback. The app now fails at startup if `PGPASSWORD` (or `DB_PASSWORD`) is not set, making misconfigured deployments obvious instead of silently connecting to the wrong database.

```js
// BEFORE
password: process.env.PGPASSWORD || process.env.DB_PASSWORD || '123456'

// AFTER
password: process.env.PGPASSWORD || process.env.DB_PASSWORD
```

---

## 6. Rate Limiting on Auth Routes

**Files:** `middleware/rateLimiter.js` *(new)*, `routes/auth.route.js`

Added IP-based rate limiting to all sensitive authentication endpoints using `express-rate-limit`.

| Endpoint | Limiter | Max | Window |
|---|---|---|---|
| `POST /api/auth/register` | registerLimiter | 5 | 15 min |
| `POST /api/auth/login` | loginLimiter | 10 | 15 min |
| `POST /api/auth/verify-email` | otpLimiter | 5 | 15 min |
| `POST /api/auth/resend-otp` | otpLimiter | 5 | 15 min |
| `POST /api/auth/forgot-password` | otpLimiter | 5 | 15 min |
| `POST /api/auth/reset-password` | otpLimiter | 5 | 15 min |

When the limit is hit, the server responds with **HTTP 429** and a standard `{ "message": "..." }` body. Standard `RateLimit-*` response headers are included.

---

## 7. Chat Creation — Transactions

**File:** `services/chat.service.js`

Both `createChatService` (1-1) and `createGroupChatService` (group) now wrap their DB writes in a PostgreSQL transaction (`BEGIN / COMMIT / ROLLBACK`). Previously, if any step after chat creation failed (e.g. adding a member), the chat row would be left orphaned in the database with no members.

---

## 8. Duplicate 1-1 Chat Prevention

**Files:** `database/queries/chats.js`, `services/chat.service.js`

Added `findDirectChat(pool, userId1, userId2)` query. `createChatService` now checks for an existing direct chat between the two users before creating one. Attempting to create a duplicate returns **HTTP 400**.

This matches WhatsApp behaviour — one conversation per user pair.

---

## 9. Group Chat — Member ID Validation

**File:** `services/chat.service.js`

`createGroupChatService` now validates that all provided `memberIds` exist in the `users` table before starting the transaction. Previously, a nonexistent user ID would cause a PostgreSQL FK violation mid-loop, leaving the group partially created. Now the entire request is rejected upfront with **HTTP 400**.

---

## 10. Message Pagination — Limit Capped

**File:** `services/message.service.js`

The `?limit=` query parameter for `GET /api/messages/:chatId` is now clamped to the range `[1, 100]`. Sending `?limit=99999` no longer triggers an expensive full-table scan. Default remains 50.

---

## Required `.env` Changes Before Deploy

| Variable | Action |
|---|---|
| `JWT_SECRET_KEY` | Replace with a strong random value: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `JWT_REFRESH_SECRET_KEY` | Same as above |
| `CORS_ORIGIN` | Set to your frontend's domain, e.g. `https://myapp.com` |
| `PGPASSWORD` | Must be set — no fallback anymore |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | Update to the server's absolute path |

---

---

# Session — 2026-03-07

---

## 11. Real-time Unread Count (`unread_count_update`)

**File:** `services/message.service.js`

**Problem:** `unreadCount` was only returned in `GET /chats`. It was never pushed via socket, so chat list badges required a full page refresh.

The server now emits `unread_count_update` to each user's personal socket room (`user:{userId}`) in 3 situations:

| Trigger | Recipient | `unreadCount` |
|---|---|---|
| New message sent | Every recipient except sender | Fresh DB count |
| `POST /messages/chat/:chatId/read-all` | The calling user | `0` |
| `POST /messages/:messageId/read` | The calling user | Fresh DB count |

**Frontend — listen once after connecting:**
```js
socket.on('unread_count_update', ({ chatId, unreadCount }) => {
    // update the badge for that chat in your list
});
```
Seed initial values from `GET /chats` on first load, then keep in sync via this event only.

---

## 12. `new_message` Also Emitted to Personal User Room

**File:** `services/message.service.js`

`new_message` was previously only emitted to the chat socket room (`chat:{chatId}`). Users who had not yet called `join_chat` never received it.

Now `emitToUser` is also called for each recipient individually, guaranteeing delivery regardless of chat room membership.

> **Frontend note:** A user who has both joined the chat room and is connected to their user room will receive `new_message` twice. Deduplicate by message `id`.

---

## 13. Chat Members Returned in Responses

**Problem:** No endpoint ever included a `members` array. The DB function `getChatMembersByChatId` existed but was never wired up. Frontend always showed Members (0).

**Files changed:**

| File | Change |
|---|---|
| `database/queries/chat_members.js` | `getChatMembersByChatId` now JOINs `users` — returns `username` + `avatar` |
| `services/chat.service.js` | Added private `getChatWithMembers` helper; used by `getChatByIdService`, `createChatService`, `createGroupChatService`, `addMemberToChatService` |
| `services/chat.service.js` | Added `getChatMembersService` |
| `controllers/chat.controller.js` | Added `getChatMembers` controller |
| `routes/chat.route.js` | Added `GET /api/chats/:chatId/members` |

**Member object shape:**
```json
{
  "id": 1,
  "chatId": 42,
  "userId": 7,
  "role": "creator",
  "joinedAt": "2026-03-07T...",
  "username": "hamza",
  "avatar": "https://res.cloudinary.com/..."
}
```

**Endpoints that now embed `members`:** `GET /api/chats/:chatId`, `POST /api/chats`, `POST /api/chats/group`, `POST /api/chats/:chatId/members`

**New endpoint:** `GET /api/chats/:chatId/members`

---

## 14. Cloudinary — File Uploads & Avatar Upload

**Problem:** Files were written to Railway's local disk which is ephemeral. Every redeploy wiped all uploaded files.

**Solution:** All uploads now go to Cloudinary (persistent cloud storage, CDN-backed, globally accessible).

### Action required

**1. Run this migration on Neon:**
```sql
ALTER TABLE files ADD COLUMN IF NOT EXISTS url TEXT;
```
File: `database/migrations/006_files_cloudinary_url.sql`

**2. Add these env vars on Railway:**
```
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
```
Get them from your [Cloudinary dashboard](https://cloudinary.com) → Settings → API Keys.

### Files changed

| File | Change |
|---|---|
| `services/external/cloudinary.service.js` | **NEW** — `uploadBuffer` + `deleteAsset` |
| `database/queries/files.js` | Added `url` to all SELECT / INSERT queries |
| `services/file.service.js` | Replaced all disk I/O with Cloudinary. `storageKey` = Cloudinary `public_id`, `url` = CDN URL |
| `controllers/file.controller.js` | `downloadFile` now does `res.redirect(file.url)`. Removed `fs` dependency |
| `services/user.service.js` | Added `uploadAvatarService` |
| `controllers/user.controller.js` | Added `uploadAvatar` controller |
| `routes/user.route.js` | Added `POST /api/users/me/avatar` |

### Cloudinary folder structure

| Asset | Folder | `resource_type` |
|---|---|---|
| Message files | `messages/{messageId}/` | `raw` (all file types stored as-is) |
| Avatars | `avatars/` | `image` |

### New avatar endpoint

```
POST /api/users/me/avatar
Authorization: Bearer <token>
Content-Type: multipart/form-data
field: file (image only)
```

- Images only (mimetype validated server-side)
- Re-upload automatically replaces the previous avatar (same Cloudinary public_id: `avatars/user_{userId}`)
- Returns updated user profile with new `avatar` URL

### Download behaviour change

`GET /api/files/:fileId/download` now returns **HTTP 302** redirect to the Cloudinary CDN URL instead of streaming the file. Auth check still applies before redirecting. Most HTTP clients follow redirects automatically — no frontend change needed.

---

## Summary — New & Changed Endpoints (Session 2026-03-07)

| Method | Path | Status |
|---|---|---|
| `GET` | `/api/chats/:chatId` | Changed — now includes `members` array |
| `GET` | `/api/chats/:chatId/members` | **New** |
| `POST` | `/api/chats` | Changed — response includes `members` |
| `POST` | `/api/chats/group` | Changed — response includes `members` |
| `POST` | `/api/chats/:chatId/members` | Changed — response includes `members` |
| `POST` | `/api/users/me/avatar` | **New** |
| `GET` | `/api/files/:fileId/download` | Changed — 302 redirect to Cloudinary URL |

## Summary — New Socket Events (Session 2026-03-07)

| Direction | Event | Payload | Trigger |
|---|---|---|---|
| S→C | `unread_count_update` | `{ chatId, unreadCount }` | New message / message read |
| S→C | `new_message` | message object | Now also sent to personal user room |
