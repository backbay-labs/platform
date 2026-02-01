# Supabase Storage Integration Spec

## Executive Summary

This spec defines how to extend the existing Cyntra architecture to leverage Supabase Storage for large files while maintaining the BFF as the single source of truth for metadata. The goal is to reduce local disk usage (~7GB) while preserving the local-first work graph pattern.

## Current Architecture

```
┌────────────────────────────────────────────────────────────────┐
│              Desktop App (React + Tauri)                       │
│  - Local: .beads/, .cyntra/config.yaml, .workcells/            │
│  - Cloud: syncService.ts → HTTP → BFF                          │
└─────────────────────────┬──────────────────────────────────────┘
                          │ HTTP REST
                          ▼
┌────────────────────────────────────────────────────────────────┐
│              BFF (Elysia + Prisma)                             │
│  - Routes: /api/v1/cyntra/*                                    │
│  - Auth: Supabase JWT + Wallet                                 │
│  - Sync: Push/Pull with conflict detection                     │
└─────────────────────────┬──────────────────────────────────────┘
                          │ Prisma
                          ▼
┌────────────────────────────────────────────────────────────────┐
│              Supabase (PostgreSQL + Storage)                   │
│  - Tables: cyntra_*, fab_*                                     │
│  - Storage: ❌ NOT YET CONFIGURED                              │
└────────────────────────────────────────────────────────────────┘

┌────────────────────────────────────────────────────────────────┐
│              Kernel (Python)                                   │
│  - 100% Local filesystem                                       │
│  - .cyntra/runs/, .cyntra/memory/, fab/assets/                 │
│  - ❌ NO connection to BFF or Supabase                         │
└────────────────────────────────────────────────────────────────┘
```

### Existing BFF Schema (Already Implemented)

The BFF Prisma schema already defines the complete data model:

```prisma
// Projects & Collaboration
model CyntraProject { ... }
model CyntraProjectMember { ... }

// Issues (synced from .beads)
model CyntraIssue { ... }
model CyntraIssueDep { ... }

// Runs & Workcells
model CyntraRun { ... }
model CyntraWorkcell { ... }

// Fab Assets (URLs stored, but no upload mechanism)
model FabWorld { ... }
model FabGeneration { ... }
model FabAsset {
  glbUrl          String    // ❌ Where do files come from?
  thumbnailUrl    String?
  godotPackageUrl String?
}
```

### What's Missing

1. **Supabase Storage buckets** - Not created
2. **File upload endpoints** - BFF can't receive files
3. **Kernel → BFF integration** - Kernel doesn't talk to cloud
4. **Signed URL generation** - For direct uploads

---

## Target Architecture

```
┌────────────────────────────────────────────────────────────────┐
│              Desktop App (React + Tauri)                       │
│  - Metadata: syncService → BFF                                 │
│  - Files: Direct upload to Supabase Storage (signed URLs)      │
└───────────────┬─────────────────────┬──────────────────────────┘
                │                     │
                │ HTTP REST           │ Signed URL Upload
                ▼                     ▼
┌───────────────────────────┐  ┌─────────────────────────────────┐
│   BFF (Elysia + Prisma)   │  │   Supabase Storage              │
│   - /cyntra/upload/url    │  │   - fab-assets (public)         │
│   - /cyntra/sync/*        │──│   - fab-library (public)        │
│   - Auth & permissions    │  │   - run-outputs (private)       │
└───────────────────────────┘  │   - moodboards (private)        │
                │              └─────────────────────────────────┘
                │ Prisma                     ▲
                ▼                            │ Direct Upload
┌───────────────────────────┐                │
│   Supabase PostgreSQL     │                │
│   - cyntra_*, fab_*       │                │
└───────────────────────────┘                │
                                             │
┌────────────────────────────────────────────┴───────────────────┐
│              Kernel (Python)                                   │
│  - Metadata: kernel_client → BFF (run completions, assets)     │
│  - Files: Direct upload to Supabase Storage (service key)      │
│  - Local: .beads, config.yaml stay local                       │
└────────────────────────────────────────────────────────────────┘
```

### Key Decisions

| Component | Metadata (DB) | Large Files |
|-----------|--------------|-------------|
| Desktop | BFF (HTTP) | Supabase Storage (signed URL) |
| Kernel | BFF (HTTP) | Supabase Storage (service key) |
| Tauri | IPC passthrough | IPC passthrough |
| BFF | Prisma → Postgres | Generate signed URLs |

**Rationale:**
1. **BFF remains single source of truth** for permissions, conflict resolution
2. **Direct storage upload** avoids streaming large files through BFF (latency)
3. **Service key for Kernel** allows headless/CI operation without user auth
4. **Signed URLs for Desktop** maintains user-scoped permissions

---

## Implementation Plan

### Phase 1: Supabase Storage Setup

#### 1.1 Create Storage Buckets

```sql
-- Run in Supabase SQL editor

-- Public bucket for published assets
INSERT INTO storage.buckets (id, name, public)
VALUES ('fab-assets', 'fab-assets', true);

-- Public bucket for library assets
INSERT INTO storage.buckets (id, name, public)
VALUES ('fab-library', 'fab-library', true);

-- Private bucket for run outputs
INSERT INTO storage.buckets (id, name, public)
VALUES ('run-outputs', 'run-outputs', false);

-- Private bucket for moodboards
INSERT INTO storage.buckets (id, name, public)
VALUES ('moodboards', 'moodboards', false);

-- Private bucket for ML models
INSERT INTO storage.buckets (id, name, public)
VALUES ('models', 'models', false);
```

#### 1.2 Storage Policies

```sql
-- Public read for published assets
CREATE POLICY "Public read fab-assets"
ON storage.objects FOR SELECT
USING (bucket_id = 'fab-assets');

CREATE POLICY "Public read fab-library"
ON storage.objects FOR SELECT
USING (bucket_id = 'fab-library');

-- Authenticated upload to any bucket
CREATE POLICY "Authenticated upload"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (true);

-- Service role full access (for kernel)
CREATE POLICY "Service role full access"
ON storage.objects FOR ALL
TO service_role
USING (true);

-- Users can delete their own uploads
CREATE POLICY "Delete own uploads"
ON storage.objects FOR DELETE
TO authenticated
USING (auth.uid()::text = (storage.foldername(name))[1]);
```

### Phase 2: BFF Upload Endpoints

#### 2.1 Add Supabase Client to BFF

```typescript
// apps/bff/src/core/storage.ts

import { createClient, SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY!;

// Service client for generating signed URLs
export const storageClient: SupabaseClient = createClient(
  supabaseUrl,
  supabaseServiceKey,
  { auth: { persistSession: false } }
);

export interface SignedUploadUrl {
  url: string;
  path: string;
  bucket: string;
  expiresAt: string;
}

export async function generateUploadUrl(
  bucket: string,
  path: string,
  expiresIn: number = 3600
): Promise<SignedUploadUrl> {
  const { data, error } = await storageClient.storage
    .from(bucket)
    .createSignedUploadUrl(path);

  if (error) throw error;

  return {
    url: data.signedUrl,
    path: data.path,
    bucket,
    expiresAt: new Date(Date.now() + expiresIn * 1000).toISOString(),
  };
}

export function getPublicUrl(bucket: string, path: string): string {
  const { data } = storageClient.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}
```

#### 2.2 Upload Routes

```typescript
// apps/bff/src/modules/cyntra/upload.routes.ts

import { Elysia, t } from "elysia";
import { requireAuth } from "../../core/auth";
import { generateUploadUrl, getPublicUrl } from "../../core/storage";
import { cyntraRepository } from "./cyntra.repository";

const ALLOWED_BUCKETS = ["fab-assets", "fab-library", "run-outputs", "moodboards"];

export const uploadRoutes = new Elysia({ prefix: "/upload" })
  .use(requireAuth)
  .post(
    "/url",
    async ({ body, user }) => {
      const { bucket, filename, contentType, projectId } = body;

      // Validate bucket
      if (!ALLOWED_BUCKETS.includes(bucket)) {
        throw new Error(`Invalid bucket: ${bucket}`);
      }

      // Verify project access
      if (projectId) {
        await cyntraRepository.requireProjectAccess(projectId, user.id, "editor");
      }

      // Generate path with user/project namespace
      const timestamp = Date.now();
      const path = projectId
        ? `${projectId}/${user.id}/${timestamp}_${filename}`
        : `${user.id}/${timestamp}_${filename}`;

      const signedUrl = await generateUploadUrl(bucket, path);

      return {
        success: true,
        data: signedUrl,
      };
    },
    {
      body: t.Object({
        bucket: t.String(),
        filename: t.String(),
        contentType: t.Optional(t.String()),
        projectId: t.Optional(t.String()),
      }),
    }
  )
  .post(
    "/complete",
    async ({ body, user }) => {
      const { bucket, path, assetMetadata } = body;

      // Get public URL
      const publicUrl = getPublicUrl(bucket, path);

      // If asset metadata provided, create/update FabAsset
      if (assetMetadata) {
        await cyntraRepository.upsertAsset({
          ...assetMetadata,
          glbUrl: publicUrl,
          uploaderId: user.id,
        });
      }

      return {
        success: true,
        data: { publicUrl },
      };
    },
    {
      body: t.Object({
        bucket: t.String(),
        path: t.String(),
        assetMetadata: t.Optional(t.Object({
          name: t.String(),
          slug: t.String(),
          worldId: t.Optional(t.String()),
          category: t.Optional(t.String()),
          tags: t.Optional(t.Array(t.String())),
        })),
      }),
    }
  );
```

### Phase 3: Kernel Integration

#### 3.1 BFF Client for Python

```python
# kernel/src/cyntra/cloud/bff_client.py

"""
BFF Client - HTTP client for Cyntra BFF API.

Handles authentication and provides typed methods for:
- Project management
- Sync operations (push/pull)
- Upload URL generation
"""

from dataclasses import dataclass
from pathlib import Path
from typing import Any
import httpx
import structlog

logger = structlog.get_logger()


@dataclass
class BFFConfig:
    base_url: str = "http://localhost:3000/api/v1"
    service_key: str | None = None  # For headless/CI operation
    timeout: float = 30.0


@dataclass
class SignedUploadUrl:
    url: str
    path: str
    bucket: str
    expires_at: str


class BFFClient:
    """HTTP client for Cyntra BFF API."""

    def __init__(self, config: BFFConfig):
        self.config = config
        self._client = httpx.AsyncClient(
            base_url=config.base_url,
            timeout=config.timeout,
            headers=self._get_headers(),
        )

    def _get_headers(self) -> dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self.config.service_key:
            headers["Authorization"] = f"Bearer service:{self.config.service_key}"
        return headers

    async def get_upload_url(
        self,
        bucket: str,
        filename: str,
        project_id: str | None = None,
        content_type: str = "application/octet-stream",
    ) -> SignedUploadUrl:
        """Get a signed URL for uploading a file."""
        response = await self._client.post(
            "/cyntra/upload/url",
            json={
                "bucket": bucket,
                "filename": filename,
                "contentType": content_type,
                "projectId": project_id,
            },
        )
        response.raise_for_status()
        data = response.json()["data"]
        return SignedUploadUrl(**data)

    async def complete_upload(
        self,
        bucket: str,
        path: str,
        asset_metadata: dict[str, Any] | None = None,
    ) -> str:
        """Notify BFF that upload is complete, get public URL."""
        response = await self._client.post(
            "/cyntra/upload/complete",
            json={
                "bucket": bucket,
                "path": path,
                "assetMetadata": asset_metadata,
            },
        )
        response.raise_for_status()
        return response.json()["data"]["publicUrl"]

    async def push_run(
        self,
        project_id: str,
        run_summary: dict[str, Any],
    ) -> dict[str, Any]:
        """Push a run summary to the cloud."""
        response = await self._client.post(
            "/cyntra/sync/push",
            json={
                "projectId": project_id,
                "changes": {"runs": [run_summary]},
                "localSyncVersion": 0,  # Runs are append-only
            },
        )
        response.raise_for_status()
        return response.json()["data"]

    async def close(self):
        await self._client.aclose()
```

#### 3.2 Direct Supabase Storage Client

```python
# kernel/src/cyntra/cloud/storage_client.py

"""
Supabase Storage Client - Direct file upload/download.

Uses service key for headless operation. For user-scoped uploads,
get signed URLs from BFF instead.
"""

from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO
import httpx
import structlog

logger = structlog.get_logger()


@dataclass
class StorageConfig:
    supabase_url: str
    service_key: str
    timeout: float = 300.0  # 5 min for large uploads


class StorageClient:
    """Direct Supabase Storage client using service key."""

    def __init__(self, config: StorageConfig):
        self.config = config
        self.base_url = f"{config.supabase_url}/storage/v1"
        self._client = httpx.AsyncClient(
            timeout=config.timeout,
            headers={
                "Authorization": f"Bearer {config.service_key}",
                "apikey": config.service_key,
            },
        )

    async def upload(
        self,
        bucket: str,
        path: str,
        file: Path | BinaryIO,
        content_type: str = "application/octet-stream",
        upsert: bool = True,
    ) -> str:
        """Upload file to Supabase Storage, return public URL."""
        url = f"{self.base_url}/object/{bucket}/{path}"

        if isinstance(file, Path):
            with open(file, "rb") as f:
                data = f.read()
        else:
            data = file.read()

        headers = {
            "Content-Type": content_type,
            "x-upsert": str(upsert).lower(),
        }

        response = await self._client.post(url, content=data, headers=headers)
        response.raise_for_status()

        # Return public URL
        return f"{self.config.supabase_url}/storage/v1/object/public/{bucket}/{path}"

    async def download(self, bucket: str, path: str, dest: Path) -> Path:
        """Download file from Supabase Storage."""
        url = f"{self.base_url}/object/{bucket}/{path}"
        response = await self._client.get(url)
        response.raise_for_status()

        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(response.content)
        return dest

    async def delete(self, bucket: str, paths: list[str]) -> None:
        """Delete files from storage."""
        url = f"{self.base_url}/object/{bucket}"
        response = await self._client.delete(url, json={"prefixes": paths})
        response.raise_for_status()

    async def list(self, bucket: str, prefix: str = "") -> list[dict]:
        """List files in bucket with prefix."""
        url = f"{self.base_url}/object/list/{bucket}"
        response = await self._client.post(url, json={"prefix": prefix})
        response.raise_for_status()
        return response.json()

    async def close(self):
        await self._client.aclose()
```

#### 3.3 Unified Cloud Manager

```python
# kernel/src/cyntra/cloud/manager.py

"""
Cloud Manager - Orchestrates BFF and Storage clients.

Provides high-level operations for:
- Uploading render outputs
- Syncing run metadata
- Downloading assets
"""

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any
import asyncio
import structlog

from .bff_client import BFFClient, BFFConfig
from .storage_client import StorageClient, StorageConfig

logger = structlog.get_logger()


@dataclass
class CloudConfig:
    # BFF settings
    bff_url: str = "http://localhost:3000/api/v1"
    bff_service_key: str | None = None

    # Supabase settings
    supabase_url: str | None = None
    supabase_service_key: str | None = None

    # Behavior
    enabled: bool = True
    upload_renders: bool = True
    upload_assets: bool = True
    sync_runs: bool = True


class CloudManager:
    """
    Unified cloud operations manager.

    Coordinates between BFF (metadata) and Supabase Storage (files).
    """

    def __init__(self, config: CloudConfig):
        self.config = config
        self._bff: BFFClient | None = None
        self._storage: StorageClient | None = None

        if config.enabled:
            self._bff = BFFClient(BFFConfig(
                base_url=config.bff_url,
                service_key=config.bff_service_key,
            ))

            if config.supabase_url and config.supabase_service_key:
                self._storage = StorageClient(StorageConfig(
                    supabase_url=config.supabase_url,
                    service_key=config.supabase_service_key,
                ))

    @property
    def is_connected(self) -> bool:
        return self._bff is not None

    async def upload_render_output(
        self,
        run_id: str,
        output_dir: Path,
        project_id: str | None = None,
    ) -> dict[str, str]:
        """
        Upload all render outputs to cloud storage.

        Returns mapping of local paths to public URLs.
        """
        if not self._storage or not self.config.upload_renders:
            return {}

        uploaded = {}
        bucket = "run-outputs"

        # Upload all files in output directory
        for file_path in output_dir.rglob("*"):
            if file_path.is_file():
                relative = file_path.relative_to(output_dir)
                storage_path = f"{run_id}/{relative}"

                content_type = self._guess_content_type(file_path)
                url = await self._storage.upload(
                    bucket, storage_path, file_path, content_type
                )
                uploaded[str(file_path)] = url

                logger.info(
                    "Uploaded render output",
                    path=str(relative),
                    url=url,
                )

        return uploaded

    async def upload_asset(
        self,
        asset_path: Path,
        name: str,
        slug: str,
        project_id: str | None = None,
        world_id: str | None = None,
        category: str = "prop",
        tags: list[str] | None = None,
    ) -> str:
        """Upload asset to library and register metadata."""
        if not self._storage or not self._bff:
            raise RuntimeError("Cloud not configured")

        bucket = "fab-library"
        storage_path = f"assets/{slug}/{asset_path.name}"

        # Upload file
        url = await self._storage.upload(
            bucket, storage_path, asset_path,
            content_type=self._guess_content_type(asset_path),
        )

        # Register with BFF
        await self._bff.complete_upload(
            bucket, storage_path,
            asset_metadata={
                "name": name,
                "slug": slug,
                "worldId": world_id,
                "category": category,
                "tags": tags or [],
            },
        )

        return url

    async def sync_run_completion(
        self,
        project_id: str,
        run_id: str,
        status: str,
        metrics: dict[str, Any],
    ) -> None:
        """Notify BFF of run completion."""
        if not self._bff or not self.config.sync_runs:
            return

        await self._bff.push_run(project_id, {
            "id": run_id,
            "status": status,
            **metrics,
        })

    async def download_asset(
        self,
        url: str,
        dest: Path,
    ) -> Path:
        """Download asset from URL to local path."""
        # Parse bucket and path from URL
        # URL format: https://xxx.supabase.co/storage/v1/object/public/bucket/path
        parts = url.split("/storage/v1/object/public/")
        if len(parts) != 2:
            raise ValueError(f"Invalid storage URL: {url}")

        bucket_path = parts[1]
        bucket, *path_parts = bucket_path.split("/")
        path = "/".join(path_parts)

        if self._storage:
            return await self._storage.download(bucket, path, dest)
        else:
            # Fallback to HTTP download
            async with httpx.AsyncClient() as client:
                response = await client.get(url)
                response.raise_for_status()
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(response.content)
                return dest

    def _guess_content_type(self, path: Path) -> str:
        """Guess content type from file extension."""
        ext = path.suffix.lower()
        return {
            ".png": "image/png",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".webp": "image/webp",
            ".glb": "model/gltf-binary",
            ".gltf": "model/gltf+json",
            ".blend": "application/x-blender",
            ".json": "application/json",
            ".yaml": "application/x-yaml",
            ".yml": "application/x-yaml",
            ".exr": "image/x-exr",
            ".hdr": "image/vnd.radiance",
        }.get(ext, "application/octet-stream")

    async def close(self):
        if self._bff:
            await self._bff.close()
        if self._storage:
            await self._storage.close()
```

### Phase 4: Integration Points

#### 4.1 Render Harness Integration

```python
# In kernel/src/cyntra/fab/render.py

from cyntra.cloud import CloudManager, CloudConfig

class RenderHarness:
    def __init__(self, cloud: CloudManager | None = None, **kwargs):
        self.cloud = cloud

    async def render_and_upload(
        self,
        asset_path: Path,
        config: GateConfig,
        run_id: str,
        project_id: str | None = None,
    ) -> RenderResult:
        """Render asset and optionally upload to cloud."""
        result = self._execute_render(asset_path, config, self.output_dir)

        if self.cloud and result.success:
            urls = await self.cloud.upload_render_output(
                run_id, self.output_dir, project_id
            )
            result.cloud_urls = urls

        return result
```

#### 4.2 World Runner Integration

```python
# In kernel/src/cyntra/fab/world_runner.py

class WorldRunner:
    async def run_with_cloud(
        self,
        world_config: WorldConfig,
        project_id: str | None = None,
    ) -> WorldResult:
        result = await self.run(world_config)

        if self.cloud and result.success:
            # Upload final GLB
            if result.glb_path:
                url = await self.cloud.upload_asset(
                    result.glb_path,
                    name=world_config.world_id,
                    slug=world_config.world_id,
                    project_id=project_id,
                    world_id=world_config.world_id,
                )
                result.glb_url = url

            # Sync run completion
            await self.cloud.sync_run_completion(
                project_id=project_id,
                run_id=result.run_id,
                status="success" if result.success else "failed",
                metrics=result.to_metrics(),
            )

        return result
```

---

## Configuration

### Environment Variables

```bash
# .env.local (kernel)

# BFF connection
BFF_URL=http://localhost:3000/api/v1
BFF_SERVICE_KEY=your-service-key  # For headless operation

# Direct Supabase (for large file uploads)
SUPABASE_URL=https://xxxxx.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key

# Feature flags
CYNTRA_CLOUD_ENABLED=true
CYNTRA_UPLOAD_RENDERS=true
CYNTRA_UPLOAD_ASSETS=true
CYNTRA_SYNC_RUNS=true
```

### Kernel Config Extension

```yaml
# .cyntra/config.yaml

cloud:
  enabled: true
  bff_url: ${BFF_URL:-http://localhost:3000/api/v1}
  supabase_url: ${SUPABASE_URL}

  upload:
    renders: true      # Upload render outputs
    assets: true       # Upload final assets
    manifests: true    # Upload build manifests

  sync:
    runs: true         # Sync run completions
    issues: false      # Issues sync via desktop app
```

---

## Disk Space Recovery

After full implementation:

| Before | After | Savings |
|--------|-------|---------|
| fab/assets/ (2.7GB) | ~200MB (active only) | 2.5GB |
| fab/outora-library/ (2.3GB) | Streamed on demand | 2.3GB |
| .cyntra/runs/ (variable) | Remote only | 100% |
| Total | | ~5GB+ |

### Cache Management

```python
# Local cache with LRU eviction
cache_config:
  max_size_gb: 5
  eviction_policy: lru
  keep_recent_days: 7
```

---

## Security

1. **Service Key** - Only for kernel (CI/headless), never exposed to frontend
2. **Signed URLs** - Short-lived (1 hour) for desktop uploads
3. **RLS Policies** - User-scoped access to private buckets
4. **Bucket Policies** - Public read only for published assets

---

## Migration Path

### Step 1: BFF Changes (Day 1-2)
- Add Supabase Storage client
- Add upload endpoints
- Add storage policies

### Step 2: Kernel Client (Day 3-4)
- Implement BFFClient
- Implement StorageClient
- Implement CloudManager

### Step 3: Integration (Day 5-6)
- Update RenderHarness
- Update WorldRunner
- Add configuration

### Step 4: Testing (Day 7)
- E2E upload/download tests
- Performance benchmarks
- Failure recovery tests

---

## Rollback

Set environment variable to disable cloud:
```bash
CYNTRA_CLOUD_ENABLED=false
```

All operations will fall back to local filesystem.
