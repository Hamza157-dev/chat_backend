-- =============================================================================
-- Migration: 002_roles_and_chats
-- 1) Global roles: migrate users.role to USER, MODERATOR, ADMIN, OWNER
-- 2) Chats and chat_members tables with per-chat roles: member, admin, creator
-- Run after 001_initial_auth.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Global roles: normalize existing values and set default
-- -----------------------------------------------------------------------------
UPDATE users
SET role = CASE
    WHEN LOWER(role) = 'admin' THEN 'ADMIN'
    WHEN LOWER(role) IN ('service_provider', 'moderator') THEN 'MODERATOR'
    WHEN LOWER(role) = 'owner' THEN 'OWNER'
    ELSE 'USER'
END
WHERE role IS NOT NULL;

ALTER TABLE users ALTER COLUMN role SET DEFAULT 'USER';

-- Optional: enforce allowed values (PostgreSQL 12+ CHECK)
-- ALTER TABLE users ADD CONSTRAINT chk_users_role
--   CHECK (role IN ('USER', 'MODERATOR', 'ADMIN', 'OWNER'));

-- -----------------------------------------------------------------------------
-- 2. Chats table
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS chats (
    id              BIGSERIAL PRIMARY KEY,
    name            VARCHAR(255),
    is_group        BOOLEAN NOT NULL DEFAULT false,
    created_by      BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chats_created_by ON chats (created_by);

-- -----------------------------------------------------------------------------
-- 3. Chat members with per-chat role (member, admin, creator)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS chat_members (
    id          BIGSERIAL PRIMARY KEY,
    chat_id     BIGINT NOT NULL REFERENCES chats (id) ON DELETE CASCADE,
    user_id     BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    role        VARCHAR(20) NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin', 'creator')),
    joined_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (chat_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_chat_members_chat_id ON chat_members (chat_id);
CREATE INDEX IF NOT EXISTS idx_chat_members_user_id ON chat_members (user_id);
