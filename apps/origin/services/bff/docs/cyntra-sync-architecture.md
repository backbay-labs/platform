# Cyntra Cloud Sync Architecture

## Overview

Hybrid local-first sync model enabling team collaboration on Cyntra projects while preserving offline functionality.

## Design Principles

1. **Local-First**: Cyntra works fully offline; cloud sync is additive
2. **Selective Sync**: Only metadata syncs; large files use storage URLs
3. **Conflict-Aware**: Detect conflicts, prefer explicit resolution over silent overwrites
4. **Incremental**: Sync deltas, not full state dumps

## Data Classification

### Always Local (Never Synced)
- `.cyntra/runs/*/` - Raw run outputs (too large)
- `.cyntra/logs/` - Detailed event logs
- `node_modules/`, build artifacts
- Worktree contents (git handles this)

### Synced Metadata
- Project configuration and team settings
- Issue/bead definitions (title, status, tags)
- Run summaries (duration, cost, outcome)
- World definitions and generation history
- Asset metadata and quality scores

### Cloud Storage (S3/Supabase)
- GLB/GLTF files for asset library
- Rendered thumbnails and previews
- Exported Godot packages

## Sync Model

```
┌─────────────────────────────────────────────────────────────┐
│  Local Project (.cyntra/, .beads/)                          │
│  Source of truth for active work                            │
└─────────────────────────────┬───────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  Sync Agent (Desktop App)                                   │
│  - Watches local file changes                               │
│  - Batches updates (debounced)                              │
│  - Handles conflict detection                               │
└─────────────────────────────┬───────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  BFF API (/api/cyntra/sync)                                 │
│  - Validates permissions                                    │
│  - Applies changes to Postgres                              │
│  - Returns conflicts for resolution                         │
└─────────────────────────────┬───────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  Supabase Postgres                                          │
│  Cloud source of truth for shared state                     │
└─────────────────────────────────────────────────────────────┘
```

## Conflict Resolution

### Issue/Bead Conflicts
```typescript
interface SyncConflict {
  entityType: "issue" | "world" | "asset";
  entityId: string;
  localVersion: number;
  remoteVersion: number;
  localUpdatedAt: Date;
  remoteUpdatedAt: Date;
  localChanges: JsonPatch[];
  remoteChanges: JsonPatch[];
}

// Resolution strategies:
// 1. "local-wins" - Push local, overwrite remote
// 2. "remote-wins" - Pull remote, overwrite local
// 3. "merge" - Apply non-conflicting changes from both
// 4. "manual" - Present diff to user for resolution
```

### Default Strategies by Field
| Field | Strategy | Rationale |
|-------|----------|-----------|
| status | last-write-wins | Status changes are intentional |
| title | manual | Names matter, ask user |
| description | merge (append) | Can combine descriptions |
| tags | union | Tags are additive |
| dkPriority | last-write-wins | Priority is contextual |

## Sync Operations

### Push (Local → Cloud)
```typescript
POST /api/cyntra/sync/push
{
  projectId: string;
  changes: {
    issues: IssueDelta[];
    worlds: WorldDelta[];
    runs: RunSummary[];  // Append-only
  };
  localSyncVersion: number;
}

// Response
{
  accepted: boolean;
  conflicts?: SyncConflict[];
  newSyncVersion: number;
}
```

### Pull (Cloud → Local)
```typescript
POST /api/cyntra/sync/pull
{
  projectId: string;
  lastSyncVersion: number;
}

// Response
{
  changes: {
    issues: Issue[];
    worlds: World[];
    assets: AssetMetadata[];
  };
  currentSyncVersion: number;
  hasMore: boolean;  // For pagination
}
```

### Status Check
```typescript
GET /api/cyntra/sync/status?projectId={id}

// Response
{
  lastSyncedAt: Date;
  localVersion: number;
  remoteVersion: number;
  pendingChanges: number;
  conflicts: number;
}
```

## Local Sync State

Stored in `.cyntra/sync.json`:
```json
{
  "projectId": "clx123...",
  "lastSyncedAt": "2025-01-11T10:30:00Z",
  "syncVersion": 42,
  "pendingPush": [
    { "type": "issue", "id": "abc123", "action": "update" }
  ],
  "conflicts": [],
  "enabled": true
}
```

## Asset Library

### Upload Flow
1. User marks asset for sharing → triggers upload
2. Desktop app uploads GLB to Supabase Storage
3. BFF creates `FabAsset` record with storage URL
4. Asset appears in team's shared library

### Download Flow
1. User browses asset library in desktop app
2. Clicks "Import" on an asset
3. Desktop downloads GLB from storage URL
4. Copies to local project's fab/vault/

### Asset Versioning
- Each upload creates new `FabAssetVersion`
- Semantic versioning (1.0.0, 1.0.1, etc.)
- Can pin specific version in world config

## Security Model

### Project Permissions
- **owner**: Full control, can delete project
- **admin**: Manage members, edit all
- **editor**: Edit issues, worlds, assets
- **viewer**: Read-only access

### API Authentication
- Supabase JWT from desktop app
- Project membership validated on each request
- Rate limiting per user

## Implementation Phases

### Phase 1: Project & Issue Sync
- [ ] Add Prisma models
- [ ] Implement push/pull endpoints
- [ ] Add sync agent to desktop app
- [ ] Basic conflict detection

### Phase 2: Asset Library
- [ ] Supabase Storage setup
- [ ] Asset upload/download
- [ ] Library browsing UI
- [ ] Import to project

### Phase 3: Real-time Collaboration
- [ ] Supabase Realtime subscriptions
- [ ] Live presence indicators
- [ ] Optimistic updates

### Phase 4: Advanced Features
- [ ] Merge conflict UI
- [ ] Activity feed
- [ ] Audit log
- [ ] Webhooks for CI/CD
