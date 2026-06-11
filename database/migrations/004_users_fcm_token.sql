-- =============================================================================
-- Migration: 004_users_fcm_token
-- Add optional FCM token column for push notifications.
-- Run after 003_users_messages_files_notifications.sql
-- =============================================================================

ALTER TABLE users ADD COLUMN IF NOT EXISTS fcm_token VARCHAR(512);
