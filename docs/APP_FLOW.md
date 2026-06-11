# App Flow — User Journey

This document describes the typical flow of the chat app from the user’s perspective: login → chat screen → opening a conversation → other screens. Each step maps to backend API calls and Socket.io usage.

---

## 1. Authentication

### 1.1 Register (new user)

1. **Screen:** Registration (username, email, password, optional phone).
2. **Action:** User submits the form.
3. **API:** `POST /api/auth/register` with `{ username, email, password, phone? }`.
4. **Result:** User is created; **no tokens** are returned. User must verify email.
5. **Next:** Navigate to **Verify Email** screen.

### 1.2 Verify email

1. **Screen:** “Enter the code we sent to your email.”
2. **Action:** User enters OTP from email.
3. **API:** `POST /api/auth/verify-email` with `{ email, code }`.
4. **Result:** Email marked as verified.
5. **Next:** Navigate to **Login** (or auto-login if backend supports it).
   - Optional: `POST /api/auth/resend-otp` with `{ email }` to resend OTP.

### 1.3 Login (existing user)

1. **Screen:** Login (email, password).
2. **Action:** User submits credentials.
3. **API:** `POST /api/auth/login` with `{ email, password }`.
4. **Result:** Returns `accessToken`, `refreshToken`, and user info (`id`, `username`, `email`, `role`, `phone`).
   - If email not verified: 403; user must complete **Verify Email** first.
5. **Next:** Store tokens securely; navigate to **main app** (e.g. Chat list).

### 1.4 Token refresh (on 401)

- When any protected request returns **401**, call `POST /api/auth/refresh-token` with `{ refreshToken }`, then retry the request once.
- If refresh fails → redirect to **Login** and clear stored tokens.

### 1.5 Logout

- **API:** `POST /api/auth/logout` with `{ refreshToken }` (optional but recommended).
- **Optional:** `POST /api/auth/logout-all` (auth required) to invalidate all refresh tokens for the user.

---

## 2. After login — app entry

1. **Store** `accessToken` and `refreshToken` (e.g. secure storage).
2. **Connect Socket.io** to the same host/port as the API (e.g. `http://localhost:3000`), with `auth: { token: accessToken }` or `?token=accessToken`.
3. **Optional:** `POST /api/users/me/fcm-token` with `{ fcmToken }` to register the device for push notifications.
4. **Presence:** `POST /api/presence/me/online` so the user appears online; call `POST /api/presence/me/offline` when the app goes to background or closes.
5. **Navigate** to the **Chat list** (main screen).

---

## 3. Chat list screen

1. **Screen:** List of the user’s chats (1-1 and groups).
2. **API:** `GET /api/chats` (with `Authorization: Bearer <accessToken>`).
3. **Optional:** `GET /api/messages/unread/count` for total or per-chat unread badges.
4. **Listen:** Socket event `user_status` for presence updates (online/offline, last seen) to show status on chat list items.
5. **Actions:**
   - **Start a new 1-1 chat:** User enters the other person’s **phone number** → `POST /api/chats` with `{ otherUserPhone }`. Then navigate to that chat.
   - **Start a new group:** User enters group name and (optional) member IDs → `POST /api/chats/group` with `{ name, memberIds? }`. Then navigate to that chat.
   - **Open existing chat:** Tap a chat → navigate to **Chat conversation** screen with that `chatId`.

---

## 4. Chat conversation screen

1. **Screen:** Single chat: header (name, presence), message list, input (text / attach file).
2. **On enter:**
   - **API:** `GET /api/chats/:chatId` for chat details (name, members, etc.).
   - **API:** `GET /api/messages/:chatId?limit=50` for the first page of messages (newest first). Use `limit` and `cursor` (id + createdAt of oldest message) for “load more” older messages.
   - **Socket:** Emit `join_chat` with `chatId` to receive real-time events in this chat (e.g. new messages, typing, etc.).
3. **Sending a message:**
   - **Text/image:** `POST /api/messages` with `{ chatId, content, type }` (`type`: `text` | `image` | `file`).
   - **File:** First `POST /api/messages` with `{ chatId, type: 'file', content? }` → then `POST /api/files/upload` (multipart) with `messageId` and `file`. Use `GET /api/files/:fileId/download` to open or save files.
4. **Read receipts:** When the user sees messages, call `POST /api/messages/:messageId/read` for each message (or as your backend supports).
5. **Edit/delete:** `PUT /api/messages/:messageId` (edit) or `DELETE /api/messages/:messageId` (delete own message).
6. **On leave:** Emit `leave_chat` with `chatId` so the socket leaves the chat room.

---

## 5. Other screens and flows

### 5.1 Profile / settings

- **View:** `GET /api/users/me`.
- **Update:** `PUT /api/users/me` with `{ username, email, phone? }`.

### 5.2 Notifications

- **Screen:** In-app notifications list.
- **API:** `GET /api/notifications` to list; `POST /api/notifications/:id/read` to mark one read; `DELETE /api/notifications` to clear all.
- **Push:** If FCM is used, handle push payload (e.g. open the related chat).

### 5.3 Presence (online / last seen)

- **Online list:** `GET /api/presence/online`.
- **Last seen for a user:** `GET /api/presence/:userId/last-seen`.
- **Socket:** Keep listening to `user_status` to update UI in real time.

### 5.4 Group chat management (from chat screen or group settings)

- **Update group name:** `PUT /api/chats/:chatId` with `{ name }`.
- **Add member:** `POST /api/chats/:chatId/members` with `{ userId }`.
- **Remove member:** `DELETE /api/chats/:chatId/members/:userId`.
- **Leave group:** `POST /api/chats/:chatId/leave`.
- **Delete chat:** `DELETE /api/chats/:chatId` (creator only).

### 5.5 Files

- **Metadata:** `GET /api/files/:fileId`.
- **Download:** `GET /api/files/:fileId/download` (stream file).
- **Delete:** `DELETE /api/files/:fileId` (uploader or chat admin/creator).

### 5.6 Admin (admin role only)

- **Stats:** `GET /api/admin/stats`.
- **Ban/unban:** `POST /api/admin/ban/:userId`, `POST /api/admin/unban/:userId`.
- **Delete any message:** `DELETE /api/admin/message/:messageId`.
- **Send notification:** `POST /api/admin/notifications` with `{ title, body, userIds }`.

---

## 6. Flow diagram (simplified)

```
[Login / Register] → [Verify Email if new] → [Main app]
       ↓
  Store tokens, connect Socket, set online, (optional) FCM token
       ↓
[Chat list] ←──────────────────────────────────────────────┐
   │                                                         │
   ├─ New 1-1 (phone) → POST /chats → [Chat conversation]   │
   ├─ New group → POST /chats/group → [Chat conversation]   │
   └─ Tap chat → [Chat conversation]                        │
              │                                              │
              ├─ GET /chats/:id, GET /messages/:chatId      │
              ├─ Socket: join_chat(chatId)                  │
              ├─ Send message, file upload, read, edit…    │
              └─ On leave: leave_chat(chatId)               │
              │                                              │
              └─ Back / other screens ──────────────────────┘

Other: [Profile] [Notifications] [Presence/online] [Admin if admin]
```

---

## 7. Quick reference — main API groups

| Area                 | Purpose                                                       |
| -------------------- | ------------------------------------------------------------- |
| `/api/auth`          | Register, login, verify email, refresh, logout                |
| `/api/users`         | Me profile, FCM token; admin: user CRUD                       |
| `/api/chats`         | List chats, create 1-1/group, get chat, members, leave        |
| `/api/messages`      | Send, list by chat (cursor), edit, delete, read, unread count |
| `/api/files`         | Upload (multipart), metadata, download, delete                |
| `/api/presence`      | Online/offline, online list, last seen                        |
| `/api/notifications` | List, mark read, clear                                        |
| `/api/admin`         | Stats, ban/unban, delete message, send notification           |

For exact request/response shapes and query params, see [FRONTEND_INTEGRATION.md](FRONTEND_INTEGRATION.md). For roles and permissions, see [ROLES.md](ROLES.md).
