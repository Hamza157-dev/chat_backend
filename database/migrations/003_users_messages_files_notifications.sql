-- =============================================================================
-- Migration: 003_users_messages_files_notifications
-- 1) Users: rename name -> username; add avatar, last_seen, is_online
-- 2) Messages table (soft delete, cursor-friendly)
-- 3) Message_reads table
-- 4) Files table (message attachments)
-- 5) Notifications table
-- Run after 002_roles_and_chats.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Users: rename name to username, add avatar and presence
-- -----------------------------------------------------------------------------
ALTER TABLE users RENAME COLUMN name TO username;

ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar VARCHAR(512);
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_online BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_users_username ON users (username);
CREATE INDEX IF NOT EXISTS idx_users_is_online ON users (is_online);

-- -----------------------------------------------------------------------------
-- 2. Messages (soft delete: edited_at, deleted_at)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS messages (
    id          BIGSERIAL PRIMARY KEY,
    chat_id     BIGINT NOT NULL REFERENCES chats (id) ON DELETE CASCADE,
    sender_id   BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    content     TEXT,
    type        VARCHAR(20) NOT NULL DEFAULT 'text' CHECK (type IN ('text', 'image', 'file')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    edited_at   TIMESTAMPTZ,
    deleted_at  TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_messages_chat_id ON messages (chat_id);
CREATE INDEX IF NOT EXISTS idx_messages_sender_id ON messages (sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_chat_created ON messages (chat_id, created_at DESC, id DESC);

-- -----------------------------------------------------------------------------
-- 3. Message reads (read receipts)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS message_reads (
    id          BIGSERIAL PRIMARY KEY,
    message_id  BIGINT NOT NULL REFERENCES messages (id) ON DELETE CASCADE,
    user_id     BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    read_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (message_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_message_reads_message_id ON message_reads (message_id);
CREATE INDEX IF NOT EXISTS idx_message_reads_user_id ON message_reads (user_id);

-- -----------------------------------------------------------------------------
-- 4. Files (message attachments: one row per file, linked to message)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS files (
    id          BIGSERIAL PRIMARY KEY,
    message_id  BIGINT NOT NULL REFERENCES messages (id) ON DELETE CASCADE,
    uploaded_by  BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    storage_key  VARCHAR(512) NOT NULL,
    filename    VARCHAR(255) NOT NULL,
    mime_type   VARCHAR(128),
    size_bytes  BIGINT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_files_message_id ON files (message_id);
CREATE INDEX IF NOT EXISTS idx_files_uploaded_by ON files (uploaded_by);

-- -----------------------------------------------------------------------------
-- 5. Notifications (optional message_id/chat_id for context)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    type        VARCHAR(50) NOT NULL,
    title       VARCHAR(255),
    body        TEXT,
    message_id  BIGINT REFERENCES messages (id) ON DELETE SET NULL,
    chat_id     BIGINT REFERENCES chats (id) ON DELETE SET NULL,
    read_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications (user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications (user_id, read_at);
