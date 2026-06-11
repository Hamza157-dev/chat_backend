# Chat Backend

A real-time chat API built with Node.js, Express, PostgreSQL, and Socket.io.

## Features

- JWT authentication with refresh tokens
- Real-time messaging via Socket.io
- Message delivery and read receipts (single/double/blue ticks)
- File uploads via Cloudinary
- Push notifications via Firebase FCM
- OTP-based email verification
- Typing indicators and online presence
- Reply-to messages
- Unread message counts per chat
- Rate limiting and security headers

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js (ESM) |
| Framework | Express 5 |
| Database | PostgreSQL (`pg`) |
| Real-time | Socket.io |
| Auth | JWT + bcrypt |
| File storage | Cloudinary |
| Push notifications | Firebase Admin (FCM) |
| Email | Nodemailer |
| Validation | Joi |
| Logging | Winston |

## Project Structure

```
├── config/             # Firebase and app config
├── controllers/        # Thin request handlers
├── database/
│   ├── migrations/     # Sequential SQL migrations
│   ├── queries/        # Query functions (pool, ...args)
│   └── pool.js         # pg.Pool instance
├── middleware/         # Auth, error handling, rate limiting
├── routes/             # Express routers
├── services/           # Business logic + external services
│   └── external/       # Email, Cloudinary, Firebase, tokens
├── utils/              # Shared helpers (ServiceError, etc.)
└── validators/         # Joi schemas
```

## Getting Started

### Prerequisites

- Node.js 18+
- PostgreSQL 14+

### Setup

```bash
# 1. Clone and install
git clone <repo-url>
cd chat_backend
npm install

# 2. Configure environment
cp .env.example .env
# Fill in all values in .env

# 3. Add Firebase service account
# Download from Firebase Console → Project Settings → Service Accounts
# Save as firebase_service_account.json in the project root

# 4. Run database migrations (in order)
psql -U postgres -d chat_app -f database/migrations/001_initial_auth.sql
psql -U postgres -d chat_app -f database/migrations/002_roles_and_chats.sql
psql -U postgres -d chat_app -f database/migrations/003_users_messages_files_notifications.sql
psql -U postgres -d chat_app -f database/migrations/004_users_fcm_token.sql
psql -U postgres -d chat_app -f database/migrations/005_features.sql
psql -U postgres -d chat_app -f database/migrations/006_files_cloudinary_url.sql

# 5. Start the server
node index.js
```

## Environment Variables

Copy `.env.example` to `.env` and fill in the values.

| Variable | Description |
|---|---|
| `PORT` | Server port (default 3000) |
| `JWT_SECRET_KEY` | Secret for access tokens |
| `JWT_REFRESH_SECRET_KEY` | Secret for refresh tokens |
| `EMAIL_USER` | Gmail address for sending OTPs |
| `EMAIL_PASSWORD` | Gmail App Password |
| `EMAIL_HOST` | SMTP host (smtp.gmail.com) |
| `EMAIL_PORT` | SMTP port (587) |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | Path to Firebase service account JSON |
| `PGHOST` | PostgreSQL host |
| `PGDATABASE` | PostgreSQL database name |
| `PGUSER` | PostgreSQL user |
| `PGPASSWORD` | PostgreSQL password |
| `PGPORT` | PostgreSQL port (5432) |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |

## REST API

### Auth
| Method | Path | Description |
|---|---|---|
| POST | `/auth/register` | Register + send OTP |
| POST | `/auth/verify-otp` | Verify OTP |
| POST | `/auth/login` | Login → access + refresh tokens |
| POST | `/auth/refresh` | Refresh access token |
| POST | `/auth/logout` | Invalidate refresh token |

### Users
| Method | Path | Description |
|---|---|---|
| GET | `/users/me` | Get own profile |
| PATCH | `/users/me` | Update profile |

### Chats
| Method | Path | Description |
|---|---|---|
| GET | `/chats` | List chats with last message + unread count |
| POST | `/chats` | Create a chat |
| GET | `/chats/:chatId` | Get chat details |

### Messages
| Method | Path | Description |
|---|---|---|
| GET | `/messages/chat/:chatId` | Get messages for a chat |
| POST | `/messages` | Send a message (optional `replyToId`) |
| PATCH | `/messages/:messageId` | Edit a message |
| DELETE | `/messages/:messageId` | Delete a message |
| POST | `/messages/:messageId/delivered` | Mark delivered |
| POST | `/messages/chat/:chatId/read-all` | Mark all as read (blue tick) |
| GET | `/messages/:messageId/status` | Get tick status |

### Files
| Method | Path | Description |
|---|---|---|
| POST | `/files/upload` | Upload file → Cloudinary URL |

### Notifications
| Method | Path | Description |
|---|---|---|
| GET | `/notifications` | List notifications |
| PATCH | `/notifications/:id/read` | Mark read |

### Presence
| Method | Path | Description |
|---|---|---|
| GET | `/presence/:userId` | Get online status + last seen |

## Socket.io Events

All socket connections require a valid JWT passed as `auth.token`.

### Client → Server
| Event | Payload | Description |
|---|---|---|
| `join_chat` | `chatId` | Subscribe to chat room |
| `leave_chat` | `chatId` | Unsubscribe from chat room |
| `typing_start` | `{ chatId }` | Broadcast typing indicator |
| `typing_stop` | `{ chatId }` | Stop typing indicator |
| `message_delivered` | `{ messageId, chatId }` | Acknowledge delivery |

### Server → Client
| Event | Payload | Description |
|---|---|---|
| `new_message` | message object | New message in joined chat |
| `message_edited` | message object | Message was edited |
| `message_deleted` | `{ messageId, chatId }` | Message was deleted |
| `user_typing` | `{ chatId, userId }` | Someone is typing |
| `user_stop_typing` | `{ chatId, userId }` | Typing stopped |
| `message_status_update` | `{ messageId, chatId, status }` | Tick status changed |
| `messages_read_bulk` | `{ chatId, messageIds, readBy }` | Bulk read confirmation |
| `user_status` | `{ userId, online, lastSeen }` | Presence change |
| `unread_count_update` | `{ chatId, unreadCount }` | Unread count changed |

## Security

- Passwords hashed with bcrypt
- JWT access tokens (short-lived) + refresh tokens (DB-stored)
- Rate limiting on auth endpoints
- Helmet security headers
- Input validation via Joi on all endpoints
- File type validation on uploads
