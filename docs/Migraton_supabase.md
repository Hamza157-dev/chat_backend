# Plan: Migrate from Postgres to Supabase

**TL;DR –** Replace the `pg` driver and connection pool with Supabase's JavaScript client. Rewrite all 10 query modules to use Supabase's `.from().select()` API and PostgREST syntax instead of raw SQL. Connection pooling moves to Supabase (managed). Keep custom JWT auth, Socket.io, and the schema unchanged (migrations become initialization scripts). Update environment configuration and test all CRUD/pagination operations. Estimated scope: ~50 query functions to refactor, zero breaking changes to API contracts.

---

## Steps

### 1. Set up Supabase project and environment
- Create a Supabase project (if not already done)
- Generate API URL and anon/service role keys from Supabase dashboard
- Add to `.env`: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY`
- Remove old `PGUSER`, `PGHOST`, `PGDATABASE`, `PGPASSWORD`, `PGPORT` vars

### 2. Replace connection pool setup
- Refactor `database/pool.js` to initialize Supabase client instead of `pg.Pool`
- Import `{ createClient }` from `@supabase/supabase-js`
- Create two clients: `anonClient` (for user-level queries with RLS) and `serviceClient` (for admin/server queries)
- Export the initialized clients instead of a pool object

### 3. Rewrite query modules (all 10 files)
- Update each function signature from `(pool, ...args)` to `(supabaseClient, ...args)` or keep the same name but change internal implementation
- Replace parameterized SQL (`$1, $2`) with PostgREST API calls:
  - `SELECT` → `.from('table').select('column1,column2').eq('id', value)`
  - `WHERE` clauses → chain `.eq()`, `.gte()`, `.lt()`, etc.
  - `ORDER BY` → `.order('column', { ascending: false })`
  - `LIMIT OFFSET` → `.limit(limit).range(offset, offset+limit)` (note: use keyset pagination for better cursor support)
  - `INSERT` → `.insert(data).select()`
  - `UPDATE` → `.update(data).eq('id', id)`
  - `DELETE` → `.delete().eq('id', id)`
- Files to update:
  - `database/queries/users.js` – auth lookups, user CRUD
  - `database/queries/chats.js` – chat lists, unread counts
  - `database/queries/chat_members.js` – membership checks
  - `database/queries/messages.js` – cursor pagination (trickiest; use keyset pagination)
  - `database/queries/message_reads.js` – read receipts
  - `database/queries/message_deliveries.js` – delivery receipts
  - `database/queries/files.js` – file tracking
  - `database/queries/notifications.js` – notification CRUD
  - `database/queries/otps.js` – OTP generation/validation
  - `database/queries/refresh_tokens.js` – token revocation
- Keep the `rowToCamel()` conversion (Supabase returns camelCase by default, but double-check output)
- Keep all business logic (soft deletes, role checks, pagination bounds) unchanged

### 4. Migrate schema (migrations → Supabase)
- Option A (Recommended for simplicity): Run migrations via Supabase dashboard → SQL editor to create tables/indexes
- Option B (Programmatic): Keep migration files; run them once against Supabase via a setup script
- No changes needed to SQL files (001-005_*.sql) – PostgreSQL schema is identical on Supabase
- Verify all tables, indexes, and constraints exist in Supabase

### 5. Update database helpers
- `database/helpers.js` – likely no changes needed (unless you add Supabase-specific helpers like RLS context)
- Optionally add helpers for Supabase error handling (different from `pg` error codes)

### 6. Update service layer imports
- Each service file in `services/` that imports queries (e.g., `services/message.service.js`)
- Verify import paths still work; internal function calls remain unchanged
- No changes to business logic in services if query interfaces stay the same

### 7. Update route layer (optional)
- `routes/` files don't directly touch the database, so no changes required
- Controllers import services, which import queries – chain stays clean
- Verify error responses match (Supabase error format vs. pg error format may differ slightly)

### 8. Environment, dependencies, and configuration
- Update `package.json`: remove `"pg": "^8.18.0"`, add `"@supabase/supabase-js": "^2.x"` (latest stable)
- Create or update `.env.example` with new Supabase vars
- Verify `config/logger.js` logs still work with Supabase responses

### 9. Handle edge cases and Postgres-specific features
- **LATERAL joins** (used for efficient window queries) → rewrite using PostgREST subqueries or client-side logic
- **Composite indexes** (e.g., `idx_messages_chat_created`) → already handled by Supabase; verify in dashboard
- **ON DELETE CASCADE** → preserved in schema; ensure Supabase processes cascades (verify in migrations)
- **CHECK constraints** → preserved in schema; Supabase enforces them
- **Cursor pagination** (`(created_at, id) < ($2, $3)`) → convert to keyset pagination using `.gt()`, `.gte()` on composite keys

### 10. Test all query modules
- Unit test each query function with mock Supabase responses
- Integration test with actual Supabase instance (staging environment)
- Verify pagination (cursor logic), soft deletes, role-based membership checks
- Load test connection pooling (Supabase manages this; monitor via dashboard)

### 11. Update Socket.io integration
- `services/socket.service.js` – NO changes needed (only queries affected)
- Keep JWT verification, room management, and event handling as-is
- Presence and message delivery flow unchanged

### 12. Update external services
- `services/external/email.service.js` – likely no DB calls, but verify
- `services/external/fcmToken.service.js` – if it queries DB, update to use new client
- `services/external/otp.service.js` – verify query module changes propagate

---

## Verification

- **Unit tests**: Run tests on all refactored query modules (if test suite exists; create one if not)
- **Postman collection**: Use `postman/Chat_Backend_API.postman_collection.json` to test all endpoints (auth, messages, chats, files, etc.)
- **Cursor pagination**: Create 100+ messages in a test chat, verify pagination returns correct subset and cursor advances correctly
- **Soft deletes**: Mark a message as deleted, confirm it doesn't appear in message lists but can still be retrieved directly
- **Role checks**: Test chat member role enforcement (creator, admin, member) in queries
- **Multi-user scenarios**: Test read/delivery receipts across multiple users
- **Error handling**: Verify 404s, 401s, and 500s are still correct (may differ from old pg error codes)
- **Socket.io**: Connect multiple clients, verify typing indicators, presence, and message delivery work end-to-end

---

## Decisions

- **Driver Strategy**: Use Supabase JavaScript client (`@supabase/supabase-js`) for consistency with their API, rather than using raw `pg` against Supabase's PostgreSQL (simpler, managed pooling, built-in RLS support)
- **Auth Unchanged**: Keep custom JWT validation in `middleware/auth.js`; only pass Supabase client internally (users are still in user table, tokens still signed with `process.env.JWT_SECRET_KEY`)
- **No Real-time Migration**: Keep Socket.io for typing indicators and presence; database changes are still polled/pushed by app logic (not using Supabase Realtime)
- **Query Interface**: Maintain function signatures where possible; internal queries refactored to Supabase API (minimal disruption to calling code)
- **Schema Preservation**: All migrations/indexes/constraints kept; Supabase provides identical PostgreSQL, so no schema rewrites needed
- **Error Handling Philosophy**: Supabase errors map to HTTP status codes differently than `pg`; centralize error translation in helpers or middleware if needed
