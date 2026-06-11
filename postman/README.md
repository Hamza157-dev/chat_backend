# Postman collection

**Chat Backend API** – Postman v2.1 collection for all backend routes.

## Import

1. Open Postman.
2. **Import** → **File** → select `Chat_Backend_API.postman_collection.json`.

## Setup

1. **Collection variables** (click the collection → Variables):
   - `baseUrl`: API base URL, e.g. `http://localhost:3000/api`.
   - `accessToken`: JWT access token for authenticated requests.

2. **Getting a token**
   - Use **Auth → Login** (body: `email`, `password`).
   - Copy `accessToken` (or `token`) from the response into the collection variable `accessToken`.
   - Alternatively use **Auth → Refresh Token** with a valid `refreshToken` to get a new access token.

3. **Optional path variables** (for requests that need IDs):
   - `chatId`, `messageId`, `fileId`, `userId`, `id` – set in the request URL or in an environment.

## Auth

- **Auth** folder: no token (Register, Login, Verify Email, etc.).
- All other folders: use **Bearer Token** from the collection variable `accessToken`.

## Folders

| Folder         | Description                          |
|----------------|--------------------------------------|
| Auth           | Register, login, verify, reset, tokens |
| Users          | Me, FCM token; admin: list, get/update/delete user |
| Chats          | 1-1 by phone, group, list, get, update, delete, members, leave |
| Messages       | Send, list by chat, edit, delete, read, unread count |
| Files          | Upload (multipart: `messageId` + `file`), get, delete |
| Presence       | Me online/offline, online users, last seen |
| Notifications  | List, mark read, clear                |
| Admin          | Stats, ban/unban, delete message, send notification |

## File upload

**Upload File** uses form-data:

- `messageId`: ID of the message this file is attached to (text).
- `file`: the file (file field). Choose a file in Postman.
