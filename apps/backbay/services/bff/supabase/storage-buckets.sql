-- =============================================================================
-- Supabase Storage Buckets for Backbay BFF
-- =============================================================================
-- Run this in the Supabase SQL Editor for your Backbay project.
--
-- Buckets:
--   backbay-thumbnails  - Public read thumbnails (UI previews)
--   backbay-bundles     - Proof bundles / artifacts (private or signed URL)
--
-- Notes:
-- - This is intentionally minimal (v0). Tighten RLS policies before production.
-- - If you already use shared Cyntra buckets (e.g. `run-outputs`), you can drop
--   `backbay-bundles` and point BFF to those instead.
-- =============================================================================

-- Create buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'backbay-thumbnails',
  'backbay-thumbnails',
  true,
  10485760,
  ARRAY['image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'backbay-bundles',
  'backbay-bundles',
  false,
  524288000,
  ARRAY[
    'application/octet-stream',
    'application/zip',
    'application/json',
    'model/gltf-binary',
    'model/gltf+json',
    'image/png',
    'image/jpeg',
    'image/webp'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Enable RLS on storage.objects (required for policies below)
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Public read for thumbnails
DROP POLICY IF EXISTS "backbay-thumbnails: Public read" ON storage.objects;
CREATE POLICY "backbay-thumbnails: Public read"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'backbay-thumbnails');

-- Service role full access (recommended for server-side uploads)
DROP POLICY IF EXISTS "backbay-bundles: Service role full access" ON storage.objects;
CREATE POLICY "backbay-bundles: Service role full access"
ON storage.objects
TO service_role
USING (bucket_id = 'backbay-bundles')
WITH CHECK (bucket_id = 'backbay-bundles');

-- Verify
SELECT id, name, public, file_size_limit, created_at
FROM storage.buckets
WHERE id IN ('backbay-thumbnails', 'backbay-bundles')
ORDER BY id;

