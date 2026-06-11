# Frontend Integration Checklist

> Changes the frontend **must** handle after the pre-deploy backend hardening.
> Each item below describes a new behaviour that differs from the previous development build.

---

## 1. Handle HTTP 429 — Rate Limiting

All auth endpoints now return `429 Too Many Requests` when the limit is exceeded. The response body is the standard app shape:

```json
{ "message": "Too many login attempts. Please try again in 15 minutes." }
```

The response also includes a `RateLimit-Reset` header (Unix timestamp) telling you exactly when the window resets — use it to show a countdown if needed.

**What to do:**
- Catch `429` on all auth requests (login, register, verify-email, resend-otp, forgot-password, reset-password)
- Display the `message` from the response body to the user
- Optionally read `RateLimit-Reset` to show a "try again in X minutes" timer
- Disable the submit button while the limit is active

---

## 2. Handle HTTP 400 — Duplicate 1-1 Chat

Creating a direct chat with a user you already have a chat with now returns **400** instead of silently creating a second one.

```json
{ "message": "A direct chat with this user already exists" }
```

**What to do:**
- On `POST /api/chats` returning 400 with this message, navigate the user to the existing chat instead of showing an error
- Recommended: call `GET /api/chats` first and check locally whether a direct chat with that user already exists before making the create request

---

## 3. Handle HTTP 400 — Invalid Group Member IDs

`POST /api/chats/group` now validates every ID in the `memberIds` array before creating the group. If any ID doesn't exist in the database, the entire request is rejected.

```json
{ "message": "One or more member IDs do not exist" }
```

**What to do:**
- Always build `memberIds` from users returned by the search API (`GET /api/users/search`) — never from manually typed IDs
- If this error occurs, prompt the user to re-select members from the search list

---

## 4. CORS — Set Credentials on All Requests

The backend now sends explicit `Access-Control-Allow-Origin` headers (only from the configured origin). Requests from unlisted origins are blocked by the browser.

**What to do:**
- Make sure your HTTP client sends requests from the correct origin
- If you use cookies or `withCredentials`, ensure your base URL exactly matches `CORS_ORIGIN` set in the backend env (no trailing slash, correct protocol)
- If you use `axios`, set `withCredentials: true` at the instance level:

```js
const api = axios.create({
    baseURL: 'https://api.yourapp.com',
    withCredentials: true,
});
```

- If you use `fetch`, add `credentials: 'include'` to requests that send auth headers

---

## 5. Socket.io Connection — Same CORS Rules Apply

The WebSocket connection is subject to the same origin restriction. A socket from an unlisted origin will be rejected at the handshake level.

**What to do:**
- Connect from the same origin that's listed in `CORS_ORIGIN`
- Pass the JWT in `auth.token` (preferred) not in the query string:

```js
// Correct
const socket = io('https://api.yourapp.com', {
    auth: { token: localStorage.getItem('accessToken') },
});

// Avoid — token appears in server logs
const socket = io('https://api.yourapp.com?token=...');
```

---

## 6. Message Pagination — Limit is Capped at 100

`GET /api/messages/:chatId?limit=N` now silently clamps `N` to the range `[1, 100]`. Requesting more than 100 messages per page returns exactly 100.

**What to do:**
- Don't request more than 100 per page — there's no benefit
- Recommended page size is **50** (default) or **30** for mobile
- Implement proper cursor-based pagination using the `cursor` from the last item in the list:

```js
// First page
GET /api/messages/:chatId

// Next page — pass id + createdAt of the oldest message in the current list
GET /api/messages/:chatId?cursor[id]=123&cursor[createdAt]=2025-01-01T00:00:00Z&limit=50
```

---

## 7. Body Size Limit — 10 KB per Request

The server now rejects request bodies larger than 10 KB with `413 Payload Too Large`. This affects `Content-Type: application/json` and `application/x-www-form-urlencoded` requests.

**What to do:**
- For image and file uploads, always use the dedicated `POST /api/files/upload` multipart endpoint — never embed binary data in JSON
- Text message content should be capped on the frontend (e.g., 2000 characters max) before sending

---

## 8. Health Check Endpoint

A new `GET /health` endpoint is available for monitoring:

```
GET /health → 200 { "status": "ok" }
```

**What to do:**
- Use this in your deployment pipeline or uptime monitor (UptimeRobot, BetterStack, etc.)
- Do **not** require authentication to call it

---

## Quick Reference — New Error Codes to Handle

| Status | Trigger | Recommended UX |
|---|---|---|
| `400` | Duplicate 1-1 chat | Navigate to existing chat |
| `400` | Invalid member IDs in group | Re-select members from search |
| `413` | Request body > 10 KB | Show "Message too long" validation |
| `429` | Rate limit hit on auth | Show countdown, disable submit |

---

---

# Session — 2026-03-07

---

## 9. Real-time Unread Badges (`unread_count_update`)

The backend now pushes badge counts via socket. You no longer need to re-fetch `GET /chats` to refresh them.

**On app load — seed from REST:**
```js
const chats = await GET('/api/chats');
chats.forEach(chat => setBadge(chat.id, chat.unreadCount));
```

**Then keep in sync via socket (listen once after connecting):**
```js
socket.on('unread_count_update', ({ chatId, unreadCount }) => {
    setBadge(chatId, unreadCount);
});
```

**When it fires:**
- Someone sends you a message → your badge for that chat goes up
- You open a chat and call `POST /api/messages/chat/:chatId/read-all` → badge resets to `0`
- You call `POST /api/messages/:messageId/read` → badge decreases by 1

---

## 10. Deduplicate `new_message` Events

`new_message` is now emitted to your personal socket room **and** the chat room. If you have called `join_chat`, you will receive the event **twice**.

**Fix — deduplicate by message `id`:**
```js
const seenMessageIds = new Set();

socket.on('new_message', (message) => {
    if (seenMessageIds.has(message.id)) return;
    seenMessageIds.add(message.id);
    // handle normally
});
```

---

## 11. Chat Members — Stop Showing Members (0)

Every chat response now includes a `members` array. Read it directly — no extra request needed.

**Member object:**
```json
{
  "userId": 7,
  "username": "hamza",
  "avatar": "https://res.cloudinary.com/...",
  "role": "creator",
  "joinedAt": "2026-03-07T10:00:00Z"
}
```

**Endpoints that now embed `members`:**
- `GET /api/chats/:chatId`
- `POST /api/chats`
- `POST /api/chats/group`
- `POST /api/chats/:chatId/members`

**New endpoint — fetch members on demand:**
```
GET /api/chats/:chatId/members
Authorization: Bearer <token>
```
Use this on the group info screen to refresh the member list without re-fetching the full chat.

**Roles to handle:** `creator`, `admin`, `member`
- Show edit/delete group controls only to `creator` / `admin`
- Show remove member button only to `creator` / `admin` (or the member removing themselves)

---

## 12. Avatar Upload

**New endpoint:**
```
POST /api/users/me/avatar
Authorization: Bearer <token>
Content-Type: multipart/form-data
field name: file
```

- Images only (jpg, png, webp, etc.) — server rejects other types with `400`
- Max 20 MB
- Re-uploading replaces the previous avatar automatically

**Response — updated user profile:**
```json
{
  "message": "Avatar updated successfully",
  "user": {
    "id": 7,
    "username": "hamza",
    "avatar": "https://res.cloudinary.com/your-cloud/image/upload/avatars/user_7.jpg"
  }
}
```

**Example (React Native):**
```js
const form = new FormData();
form.append('file', {
    uri: pickedImageUri,
    name: 'avatar.jpg',
    type: 'image/jpeg',
});

const res = await fetch(`${BASE_URL}/api/users/me/avatar`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
});
const data = await res.json();
// data.user.avatar is the new CDN URL
```

---

## 13. File Downloads — Use `url` Directly

`GET /api/files/:fileId/download` now returns a **302 redirect** to a Cloudinary CDN URL instead of streaming from the server.

**Simplest approach — skip the download route entirely:**

Every file object now has a `url` field. Use it directly:
```js
const file = await GET(`/api/files/${fileId}`);
// file.url is a permanent, publicly accessible CDN link
Linking.openURL(file.url); // React Native
window.open(file.url);     // Web
```

**If you must use the download route:** make sure your HTTP client follows `302` redirects (most do by default).

---

## Quick Reference — All Endpoints (Session 2026-03-07)

| Method | Path | What's new |
|---|---|---|
| `GET` | `/api/chats/:chatId` | Now includes `members` array |
| `GET` | `/api/chats/:chatId/members` | **New** |
| `POST` | `/api/chats` | Response includes `members` |
| `POST` | `/api/chats/group` | Response includes `members` |
| `POST` | `/api/chats/:chatId/members` | Response includes updated `members` |
| `POST` | `/api/users/me/avatar` | **New** — image upload |
| `GET` | `/api/files/:fileId` | Now includes `url` field |
| `GET` | `/api/files/:fileId/download` | Now 302 redirects to CDN URL |

## Quick Reference — All Socket Events

| Direction | Event | Payload | When |
|---|---|---|---|
| S→C | `new_message` | message object | New message (now also via personal room — deduplicate!) |
| S→C | `unread_count_update` | `{ chatId, unreadCount }` | New message or read action |
| S→C | `message_status_update` | `{ messageId, chatId, status, userId/readBy }` | Tick update |
| S→C | `messages_read_bulk` | `{ chatId, messageIds, readBy }` | Bulk blue tick |
| S→C | `message_edited` | message object | Message edited |
| S→C | `message_deleted` | `{ messageId, chatId }` | Message deleted |
| S→C | `user_typing` | `{ chatId, userId }` | Typing started |
| S→C | `user_stop_typing` | `{ chatId, userId }` | Typing stopped |
| S→C | `user_status` | `{ userId, online, lastSeen }` | Presence change |
| C→S | `join_chat` | `chatId` | Join a chat room |
| C→S | `leave_chat` | `chatId` | Leave a chat room |
| C→S | `typing_start` | `{ chatId }` | User started typing |
| C→S | `typing_stop` | `{ chatId }` | User stopped typing |
| C→S | `message_delivered` | `{ messageId, chatId }` | Confirm delivery (grey double tick) |
