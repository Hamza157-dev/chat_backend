# Roles

This project uses two separate role systems: **global user roles** (account-level) and **per-chat roles** (membership-level).

---

## 1. Global user roles

Stored on the user account (`users.role`). Used for app-wide access (e.g. admin panel, user management).

| Role       | Description |
|-----------|-------------|
| **USER**  | Default for new registrations. Can use chats, messages, presence, files, notifications. Cannot access admin or user-management routes. |
| **MODERATOR** | Intended for moderation (e.g. content). Not currently used on any route; use `requireModerator` if you add moderator-only endpoints. |
| **ADMIN** | Can access `/api/admin/*` (stats, ban/unban, delete message, send notification) and user management: `GET/PUT/DELETE /api/users`, `GET/PUT/DELETE /api/users/:userId`. |
| **OWNER**  | Highest global role. Same as ADMIN for route checks; in addition, **bypasses per-chat role checks** (see below). |

**Where it’s enforced**

- **Admin routes** (`/api/admin/*`): require `auth` + `requireAdmin` (i.e. role `ADMIN`).
- **User management** (`GET /api/users`, `GET/PUT/DELETE /api/users/:userId`): require `auth` + `requireAdmin`.
- **Per-chat checks**: global **ADMIN** and **OWNER** can bypass chat membership/role checks (e.g. act as if they have the required chat role).

**Middleware**

- `requireRoles('ADMIN')` — only ADMIN (and above, if you add more roles).
- `requireAdmin` — alias for `requireRoles('ADMIN')`.
- `requireOwner` — only OWNER.
- `requireAdminOrOwner` — ADMIN or OWNER.
- `requireModerator` — only MODERATOR (and above if you implement a hierarchy).
- `requireChatRole('chatId', 'creator', 'admin')` — requires one of the given **chat** roles in that chat, or global ADMIN/OWNER (bypass).

---

## 2. Per-chat roles

Stored in `chat_members.role` per user per chat. Define what a user can do **inside a specific chat**.

| Role      | Description |
|----------|-------------|
| **member** | Can send messages, read history, leave the chat, and (for files) delete only their own uploads. Cannot add/remove members, change chat info, or delete the chat. |
| **admin** | Everything **member** can do, plus: add/remove members (except the creator), update chat name/info, delete files in the chat (uploader or chat admin/creator). Cannot delete the chat. |
| **creator** | Full control: everything **admin** can do, plus **delete the chat**. There is one creator per chat (the user who created it). |

**How it’s assigned**

- **1-1 chat:** Creator gets `creator`, the other user gets `member`.
- **Group chat:** Creator gets `creator`; everyone added via “add member” gets `member`. (You can later add logic to promote a member to `admin` if needed.)

**Where it’s enforced**

- Enforced **in the chat service** (and file service for file delete), not via route-level `requireChatRole`:
  - **Add member:** requester must be `admin` or `creator`.
  - **Remove member:** requester can remove themselves (any role), or must be `admin` or `creator` to remove someone else.
  - **Update chat info:** requester must be `admin` or `creator`.
  - **Delete chat:** requester must be `creator`.
  - **Delete file:** requester must be the uploader or a chat `admin`/`creator`.

**Bypass:** If the user’s **global** role is **ADMIN** or **OWNER**, they can perform these actions without being in the chat (handled in `requireChatRole` when you use it; chat service does not currently apply this bypass itself for every action).

---

## 3. Quick reference

| Action                    | Global role needed | Chat role needed (if not ADMIN/OWNER) |
|---------------------------|--------------------|---------------------------------------|
| Use chats, messages, etc. | Any authenticated  | Member of that chat                    |
| Add member to chat        | —                  | admin or creator                      |
| Remove member / leave     | —                  | self (leave) or admin/creator (remove)|
| Update chat info          | —                  | admin or creator                      |
| Delete chat               | —                  | creator                               |
| Delete file in chat       | —                  | uploader or admin or creator          |
| Admin panel, ban, stats   | ADMIN              | —                                     |
| List/update/delete users  | ADMIN              | —                                     |

---

## 4. Ban state

Separate from roles: `users.is_banned`. If `true`, the user gets **403** on every authenticated request (checked in `auth` middleware). Only **ADMIN** can set or clear ban via `/api/admin/ban/:userId` and `/api/admin/unban/:userId`.
