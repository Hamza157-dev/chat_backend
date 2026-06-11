-- =============================================================================
-- Migration: 005_features
-- 1) messages: add reply_to_id (swipe-to-reply)
-- 2) message_deliveries: track delivery receipts (double tick)
-- Run after 004_users_fcm_token.sql
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Reply-to support (swipe-to-reply on messages)
-- -----------------------------------------------------------------------------
ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to_id BIGINT REFERENCES messages (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_messages_reply_to ON messages (reply_to_id);

-- -----------------------------------------------------------------------------
-- 2. Message deliveries (double-tick tracking)
--    One row per (message, recipient) when recipient's device received the message.
--    Distinct from message_reads (blue ticks) which track when the user actually read it.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS message_deliveries (
    id            BIGSERIAL PRIMARY KEY,
    message_id    BIGINT NOT NULL REFERENCES messages (id) ON DELETE CASCADE,
    user_id       BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    delivered_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (message_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_message_deliveries_message ON message_deliveries (message_id);
CREATE INDEX IF NOT EXISTS idx_message_deliveries_user    ON message_deliveries (user_id);
