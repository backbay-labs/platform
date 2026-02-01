-- =============================================================================
-- Supabase Storage Buckets for Cyntra
-- =============================================================================
-- Run this in Supabase SQL Editor to create all required storage buckets.
--
-- Buckets:
--   fab-assets    - User-uploaded 3D assets (GLB, textures)
--   fab-library   - Processed/curated asset library
--   run-outputs   - World pipeline outputs (renders, GLBs)
--   moodboards    - Reference images for style transfer
--   models        - ML model weights and configs
--
-- Access patterns:
--   - Kernel uses service key for direct writes
--   - Desktop uses signed URLs via BFF
--   - Some buckets have public read for CDN delivery
-- =============================================================================

-- ─────────────────────────────────────────────────────────────────────────────
-- Create Buckets
-- ─────────────────────────────────────────────────────────────────────────────

-- fab-assets: User uploads, private by default
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'fab-assets',
  'fab-assets',
  false,
  104857600, -- 100MB limit
  ARRAY[
    'model/gltf-binary',
    'model/gltf+json',
    'application/octet-stream',
    'image/png',
    'image/jpeg',
    'image/webp'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- fab-library: Curated assets, public read for CDN
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'fab-library',
  'fab-library',
  true, -- Public for CDN delivery
  209715200, -- 200MB limit for larger packaged assets
  ARRAY[
    'model/gltf-binary',
    'model/gltf+json',
    'application/octet-stream',
    'application/zip',
    'image/png',
    'image/jpeg',
    'image/webp'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- run-outputs: Pipeline renders and exports, public read
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'run-outputs',
  'run-outputs',
  true, -- Public for viewing renders
  524288000, -- 500MB for full world exports
  ARRAY[
    'model/gltf-binary',
    'application/octet-stream',
    'application/json',
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/exr',
    'video/mp4',
    'video/webm'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- moodboards: Reference images, private
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'moodboards',
  'moodboards',
  false,
  52428800, -- 50MB limit
  ARRAY[
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- models: ML models, private
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'models',
  'models',
  false,
  5368709120, -- 5GB for large model weights
  ARRAY[
    'application/octet-stream',
    'application/x-pytorch',
    'application/safetensors',
    'application/json',
    'text/plain'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ─────────────────────────────────────────────────────────────────────────────
-- RLS Policies
-- ─────────────────────────────────────────────────────────────────────────────

-- Enable RLS on storage.objects
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- ────────────────────────────────
-- fab-assets policies
-- ────────────────────────────────

-- Allow authenticated users to upload to their own namespace
CREATE POLICY "fab-assets: Users can upload to their namespace"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'fab-assets'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Allow users to read their own files
CREATE POLICY "fab-assets: Users can read own files"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'fab-assets'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Allow users to delete their own files
CREATE POLICY "fab-assets: Users can delete own files"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'fab-assets'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Service role has full access (for kernel)
CREATE POLICY "fab-assets: Service role full access"
ON storage.objects
TO service_role
USING (bucket_id = 'fab-assets')
WITH CHECK (bucket_id = 'fab-assets');

-- ────────────────────────────────
-- fab-library policies
-- ────────────────────────────────

-- Public read for CDN
CREATE POLICY "fab-library: Public read"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'fab-library');

-- Only service role can write (kernel uploads curated assets)
CREATE POLICY "fab-library: Service role write"
ON storage.objects FOR INSERT
TO service_role
WITH CHECK (bucket_id = 'fab-library');

CREATE POLICY "fab-library: Service role update"
ON storage.objects FOR UPDATE
TO service_role
USING (bucket_id = 'fab-library')
WITH CHECK (bucket_id = 'fab-library');

CREATE POLICY "fab-library: Service role delete"
ON storage.objects FOR DELETE
TO service_role
USING (bucket_id = 'fab-library');

-- ────────────────────────────────
-- run-outputs policies
-- ────────────────────────────────

-- Public read for viewing renders
CREATE POLICY "run-outputs: Public read"
ON storage.objects FOR SELECT
TO public
USING (bucket_id = 'run-outputs');

-- Service role can write (kernel uploads outputs)
CREATE POLICY "run-outputs: Service role write"
ON storage.objects FOR INSERT
TO service_role
WITH CHECK (bucket_id = 'run-outputs');

CREATE POLICY "run-outputs: Service role update"
ON storage.objects FOR UPDATE
TO service_role
USING (bucket_id = 'run-outputs')
WITH CHECK (bucket_id = 'run-outputs');

CREATE POLICY "run-outputs: Service role delete"
ON storage.objects FOR DELETE
TO service_role
USING (bucket_id = 'run-outputs');

-- Authenticated users can also write to their project namespaces
CREATE POLICY "run-outputs: Users can upload to project namespace"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'run-outputs'
  AND (
    -- Allow if path starts with a project ID they have access to
    -- This is validated via BFF signed URLs in practice
    (storage.foldername(name))[1] IS NOT NULL
  )
);

-- ────────────────────────────────
-- moodboards policies
-- ────────────────────────────────

-- Authenticated users can upload to their namespace
CREATE POLICY "moodboards: Users can upload to their namespace"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'moodboards'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Users can read their own moodboards
CREATE POLICY "moodboards: Users can read own files"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'moodboards'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Users can delete their own moodboards
CREATE POLICY "moodboards: Users can delete own files"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'moodboards'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Service role full access
CREATE POLICY "moodboards: Service role full access"
ON storage.objects
TO service_role
USING (bucket_id = 'moodboards')
WITH CHECK (bucket_id = 'moodboards');

-- ────────────────────────────────
-- models policies
-- ────────────────────────────────

-- Only service role can read/write models
CREATE POLICY "models: Service role full access"
ON storage.objects
TO service_role
USING (bucket_id = 'models')
WITH CHECK (bucket_id = 'models');

-- Authenticated users can read public models (path starts with 'public/')
CREATE POLICY "models: Users can read public models"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'models'
  AND (storage.foldername(name))[1] = 'public'
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Verify Setup
-- ─────────────────────────────────────────────────────────────────────────────

-- List created buckets
SELECT id, name, public, file_size_limit, created_at
FROM storage.buckets
WHERE id IN ('fab-assets', 'fab-library', 'run-outputs', 'moodboards', 'models')
ORDER BY id;

-- List policies
SELECT schemaname, tablename, policyname, permissive, roles, cmd
FROM pg_policies
WHERE tablename = 'objects' AND schemaname = 'storage'
ORDER BY policyname;
