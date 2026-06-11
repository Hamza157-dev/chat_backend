-- Migration 006: add url column to files table for Cloudinary CDN URLs.
-- storage_key now holds the Cloudinary public_id (used for deletion).
-- url holds the permanent CDN URL (used for access).

ALTER TABLE files ADD COLUMN IF NOT EXISTS url TEXT;
