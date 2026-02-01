# Repository Reorganization Plan

**Date:** 2026-01-15
**Status:** Draft
**Context:** Cleaning up legacy/orphaned directories and improving top-level organization

---

## Executive Summary

The monorepo has accumulated cruft over time: orphaned directories, large tracked files, unclear naming, and scattered one-off experiments. This plan defines:

1. **Archive** - Move inactive/experimental dirs to `archive/`
2. **Consolidate** - Merge scattered infra into `infra/`
3. **Delete** - Remove one-off artifacts and slop
4. **Git cleanup** - Remove large files from history (separate coordinated step)

---

## Current State Analysis

### Top-Level Directory Inventory

| Directory | Status | Purpose |
|-----------|--------|---------|
| `apps/` | ✅ Active | Desktop, web, mobile, bff, agents-api |
| `packages/` | ✅ Active | Shared TS libs (ag-ui-ext, membrane, verify, etc.) |
| `kernel/` | ✅ Active | Python orchestrator |
| `crates/` | ✅ Active | Rust workspace |
| `fab/` | ✅ Active | 3D asset pipeline |
| `docs/` | ✅ Active | Documentation |
| `skills/` | ✅ Active | Claude skills |
| `scripts/` | ✅ Active | Utility scripts |
| `aegis-nix/` | ✅ Active | Nix deployment configs |
| `solana/` | ✅ Active | Anchor programs |
| `research/` | ⚠️ Mixed | PDFs + subprojects |
| `services/` | ⚠️ Stale | cocoindex, modal integrations |
| `train/` | ⚠️ Stale | URM submodule, pointworld |
| `ranges/` | ❌ Orphan | Nearly empty scaffolding |
| `cockpits/` | ❌ Orphan | Empty workspace configs |
| `prompts/` | ❌ Orphan | Old prompt evolution artifacts |
| `knowledge/` | ❌ Orphan | Old memory store |
| `universes/` | ❌ Orphan | Old world configs |
| `tools/` | ❌ One-off | whitepaper-swarm + bin/ |
| `build/` | ⚠️ Output | city_testbed builds (already gitignored) |
| `benches/` | ⚠️ Shared | Python benchmarks + Rust doc includes |
| `ui-gates/` | ⚠️ Misplaced | Single YAML, belongs in fab/ |

### Large Tracked Files (Problem)

| File | Size | Issue |
|------|------|-------|
| `outora_library_baked.blend` | 1.1GB | Tracked in git, bloats clone |
| `generated_image.png` | 3.1MB | Test artifact tracked in git |

### Already Gitignored (Cleanup Candidates)

| Path | Size | Notes |
|------|------|-------|
| `tmp/` | 295MB | Test artifacts, safe to delete |
| `test-ledger/` | 738MB | Solana test artifacts |
| `.glia-fab/` | — | Marked "Legacy artifacts (deprecated)" |
| `.workcells/` | — | Marked "Legacy Dev Kernel (deprecated)" |

---

## Phase 1: Archive Inactive Directories

Move experimental/orphaned directories to `archive/` to preserve history without cluttering the root.

### Files to Move

```bash
mkdir -p archive

# Orphaned directories
git mv ranges/ archive/ranges/
git mv cockpits/ archive/cockpits/
git mv prompts/ archive/prompts/
git mv knowledge/ archive/knowledge/
git mv universes/ archive/universes/

# Archive whitepaper-swarm (referenced by research/aegis-net-agentic-fabs/README.md:6)
git mv tools/whitepaper-swarm/ archive/whitepaper-swarm/

# Clean up empty tools/ if bin/ is unused
git rm -r tools/bin/ 2>/dev/null || true
rmdir tools/ 2>/dev/null || true
```

### Create archive/README.md

```markdown
# Archive

Inactive, experimental, or legacy code preserved for reference.

**Do not add new code here.** If reviving archived code, move it back to the appropriate location.

| Directory | Archived | Reason |
|-----------|----------|--------|
| ranges/ | 2026-01-15 | Unused drilling/testing scaffolds |
| cockpits/ | 2026-01-15 | Empty IDE workspace configs |
| prompts/ | 2026-01-15 | Legacy prompt evolution artifacts |
| knowledge/ | 2026-01-15 | Old memory store superseded by .claude/ |
| universes/ | 2026-01-15 | Old world configs superseded by fab/worlds/ |
| whitepaper-swarm/ | 2026-01-15 | One-off OpenAI Agents SDK experiment |
```

### Update References

Update `research/aegis-net-agentic-fabs/README.md:6`:
```diff
-- Swarm reviewer tool (OpenAI Agents SDK): `tools/whitepaper-swarm/README.md`
+- Swarm reviewer tool (OpenAI Agents SDK): `archive/whitepaper-swarm/README.md` (archived)
```

---

## Phase 2: Consolidate Infrastructure

### Create `infra/` Directory

Merge scattered infrastructure into a unified `infra/` directory.

```bash
mkdir -p infra

# Move aegis-nix (NixOS deployment)
git mv aegis-nix/ infra/nix/

# Move solana programs
git mv solana/ infra/solana/

# Move services (cocoindex, modal)
git mv services/ infra/services/

# Move train (URM, ML training)
git mv train/ infra/train/
```

### New `infra/` Structure

```
infra/
├── README.md           # Overview of infrastructure
├── nix/                # NixOS deployment (was aegis-nix/)
│   ├── flake.nix
│   ├── hosts/
│   ├── modules/
│   └── packages/
├── solana/             # Anchor programs (was solana/)
│   ├── Anchor.toml
│   ├── programs/
│   └── tests/
├── services/           # External service integrations
│   ├── cocoindex/
│   └── modal/
└── train/              # ML training
    ├── URM/            # Submodule
    └── pointworld/
```

### Required Follow-Up Edits

#### Update .gitmodules

```diff
-[submodule "train/URM"]
-	path = train/URM
-	url = https://github.com/zitian-gao/URM.git
+[submodule "infra/train/URM"]
+	path = infra/train/URM
+	url = https://github.com/zitian-gao/URM.git
```

#### Update .gitignore

```diff
-train/URM/
+infra/train/URM/
-solana/test-ledger/
+infra/solana/test-ledger/
```

#### Update .mise.toml (lines 92-104)

```diff
 [tasks.cocoindex-up]
 description = "Start CocoIndex dependencies"
-run = "docker compose -f services/cocoindex/compose.yaml up -d"
+run = "docker compose -f infra/services/cocoindex/compose.yaml up -d"

 [tasks.cocoindex-down]
 description = "Stop CocoIndex dependencies"
-run = "docker compose -f services/cocoindex/compose.yaml down"
+run = "docker compose -f infra/services/cocoindex/compose.yaml down"

 [tasks.cocoindex-neo4j-up]
 description = "Start Neo4j for CocoIndex"
-run = "docker compose -f services/cocoindex/compose.neo4j.yaml up -d"
+run = "docker compose -f infra/services/cocoindex/compose.neo4j.yaml up -d"

 [tasks.cocoindex-neo4j-down]
 description = "Stop Neo4j for CocoIndex"
-run = "docker compose -f services/cocoindex/compose.neo4j.yaml down"
+run = "docker compose -f infra/services/cocoindex/compose.neo4j.yaml down"
```

#### Update infra/nix/README.md (was aegis-nix/README.md)

```diff
-cd glia-fab/aegis-nix
+cd glia-fab/infra/nix

-  inputs.aegis-nix.url = "github:cyntra/glia-fab?dir=aegis-nix";
+  inputs.aegis-nix.url = "github:cyntra/glia-fab?dir=infra/nix";
```

#### Update infra/services/cocoindex/ Internal Docs

Update paths in:
- `infra/services/cocoindex/README.md`
- `infra/services/cocoindex/OPS.md`

Replace `services/cocoindex/` → `infra/services/cocoindex/`

---

## Phase 3: Delete Untracked Cruft

Use `git rm -r` for tracked files (clear intent, stages deletes properly) and `rm -rf` only for untracked/gitignored content.

```bash
# Clean gitignored temp directories (untracked)
rm -rf tmp/
rm -rf test-ledger/
rm -rf .glia-fab/
rm -rf coverage/
rm -rf build/  # Already gitignored at .gitignore:44
```

---

## Phase 4: Handle ui-gates/ and benches/

### ui-gates/ - Requires Code Update

Moving `ui-gates/` breaks runtime lookup at `kernel/src/cyntra/domain/ui/config.py:362`:
```python
search_paths = [Path("ui-gates"), Path(".ui-gates")]
```

**Option A: Update Code (Recommended)**

```bash
# Move the file
git mv ui-gates/ui_aesthetic_v001.yaml fab/gates/ui_aesthetic_v001.yaml
rmdir ui-gates/
```

Then update `kernel/src/cyntra/domain/ui/config.py`:
```diff
-        search_paths = [Path("ui-gates"), Path(".ui-gates")]
+        search_paths = [Path("fab/gates"), Path(".ui-gates")]
         ...
-            search_paths.append(parent / "ui-gates")
+            search_paths.append(parent / "fab" / "gates")
-            search_paths.append(parent / "apps" / "desktop" / "ui-gates")
+            search_paths.append(parent / "apps" / "desktop" / "fab" / "gates")
```

Add tests to verify gate discovery still works.

**Option B: Symlink for Compatibility**

```bash
git mv ui-gates/ui_aesthetic_v001.yaml fab/gates/ui_aesthetic_v001.yaml
ln -s fab/gates ui-gates
```

**Recommendation:** Option A - clean break, update the code.

### benches/ - Keep at Root

The root `benches/` directory is referenced by Rust doc includes at `crates/ai/src/lib.rs:50`:
```rust
#[doc = include_str!("../../benches/README.md")]
```

Moving `benches/` to `kernel/benches/` would break this include.

**Decision:** Keep `benches/` at root. Add clarifying README:

```markdown
# Benchmarks

This directory contains cross-language benchmarks.

- `code_smoke_v1/` - Python code smoke benchmarks
- README.md - Documentation (included by crates/ai Rust docs)

Language-specific benchmarks:
- Rust: `crates/benches/`
- Python: This directory
```

---

## Phase 5: Remove Large Files from Git

This is a **separate, coordinated step** that requires team coordination due to force-push.

### Step 5a: Remove from Working Tree

```bash
# Backup first
cp outora_library_baked.blend /tmp/
cp generated_image.png /tmp/

# Remove from git tracking
git rm outora_library_baked.blend generated_image.png
git commit -m "chore: remove large files from tracking"

# Add to gitignore
cat >> .gitignore << 'EOF'

# Large generated files
*.baked.blend
outora_library_baked.blend
generated_image.png
EOF
git add .gitignore
git commit -m "chore: gitignore large generated files"
```

### Step 5b: Clean Git History (Separate PR/Coordination)

**Recommended tool:** `git-filter-repo` (preferred over BFG for modern repos)

```bash
# Install git-filter-repo
pip install git-filter-repo

# Run from fresh clone
git clone --mirror git@github.com:cyntra/glia-fab.git glia-fab-mirror
cd glia-fab-mirror

# Remove files from history
git filter-repo --path outora_library_baked.blend --invert-paths
git filter-repo --path generated_image.png --invert-paths

# Force push (COORDINATE WITH TEAM FIRST)
git push --force --all
git push --force --tags
```

**Team coordination required:**
1. Announce history rewrite window
2. All team members must re-clone after force push
3. Any open PRs will need to be rebased

---

## Phase 6: Update Documentation

### Update CLAUDE.md Project Structure

Replace the Project Structure section with:

    ## Project Structure

    apps/           # Deployable applications
      desktop/      # Tauri desktop app
      web/          # Web frontend
      mobile/       # Mobile app
      bff/          # Backend-for-frontend
      agents-api/   # Agents REST API
    packages/       # Shared TypeScript libraries
    kernel/         # Python orchestrator
    crates/         # Rust workspace
    fab/            # 3D asset pipeline
      gates/        # Quality gate configs
      lookdev/      # Blender scenes
      worlds/       # World configs
    infra/          # Infrastructure
      nix/          # NixOS deployment
      solana/       # Anchor programs
      services/     # External integrations
      train/        # ML training
    benches/        # Cross-language benchmarks
    docs/           # Documentation
    scripts/        # Utility scripts
    research/       # Research projects
    archive/        # Inactive/legacy code

### Update README.md

Update the repository overview to reflect new structure.

---

## Final Directory Structure

```
/
├── apps/               # Applications
├── packages/           # Shared TS libraries
├── kernel/             # Python orchestrator
├── crates/             # Rust workspace
│   └── benches/        # Rust benchmarks
├── benches/            # Cross-language benchmarks (kept at root)
├── fab/                # 3D pipeline
│   └── gates/          # Quality configs (merged ui-gates)
├── infra/              # Infrastructure (consolidated)
│   ├── nix/            # NixOS deployment (was aegis-nix/)
│   ├── solana/         # Anchor programs (was solana/)
│   ├── services/       # External integrations (was services/)
│   └── train/          # ML training (was train/)
├── docs/               # Documentation
├── scripts/            # Utility scripts
├── skills/             # Claude skills
├── research/           # Research projects
└── archive/            # Inactive code
    ├── ranges/
    ├── cockpits/
    ├── prompts/
    ├── knowledge/
    ├── universes/
    └── whitepaper-swarm/
```

**Removed from root:**
- `outora_library_baked.blend` (1.1GB)
- `generated_image.png` (3.1MB)
- `tools/` (whitepaper-swarm archived)
- `ui-gates/` (merged into fab/gates/)
- `aegis-nix/` (now infra/nix/)
- `solana/` (now infra/solana/)
- `services/` (now infra/services/)
- `train/` (now infra/train/)
- `ranges/`, `cockpits/`, `prompts/`, `knowledge/`, `universes/` (archived)

---

## Migration Script

This script handles directory moves and file deletions. **History rewrite (Phase 5b) is a separate coordinated step.**

```bash
#!/bin/bash
# repo-reorg.sh - Execute reorganization (does NOT rewrite history)

set -e

echo "Creating pre-reorg tag..."
git tag pre-reorg-2026-01-15

echo "Phase 1: Archive inactive directories..."
mkdir -p archive
git mv ranges/ archive/
git mv cockpits/ archive/
git mv prompts/ archive/
git mv knowledge/ archive/
git mv universes/ archive/
git mv tools/whitepaper-swarm/ archive/whitepaper-swarm/
git rm -r tools/bin/ 2>/dev/null || true
rmdir tools/ 2>/dev/null || true

echo "Phase 2: Consolidate infra..."
mkdir -p infra
git mv aegis-nix/ infra/nix/
git mv solana/ infra/solana/
git mv services/ infra/services/
git mv train/ infra/train/

echo "Phase 3: Clean untracked cruft..."
rm -rf tmp/ test-ledger/ .glia-fab/ coverage/ build/

echo "Phase 4: Move ui-gates to fab/gates..."
git mv ui-gates/ui_aesthetic_v001.yaml fab/gates/
rmdir ui-gates/

echo "Phase 5a: Remove large files from tracking..."
git rm outora_library_baked.blend generated_image.png

echo "Staging all changes..."
git add -A

echo "
Next steps (manual):
1. Update kernel/src/cyntra/domain/ui/config.py search paths
2. Update .gitmodules (train/URM -> infra/train/URM)
3. Update .gitignore (train/URM/, solana/test-ledger/ -> infra/*)
4. Update .mise.toml cocoindex paths
5. Update infra/nix/README.md paths
6. Update infra/services/cocoindex/*.md paths
7. Update research/aegis-net-agentic-fabs/README.md whitepaper-swarm link
8. Add large files to .gitignore
9. Run tests
10. Commit when ready

History rewrite (Phase 5b) is a SEPARATE coordinated step - see plan doc.
"
```

---

## Validation Checklist

- [ ] All tests pass after reorganization
- [ ] `kernel/src/cyntra/domain/ui/config.py` updated for fab/gates/ paths
- [ ] `.gitmodules` updated for infra/train/URM
- [ ] `.gitignore` updated (infra/train/URM/, infra/solana/test-ledger/)
- [ ] `.mise.toml` updated for infra/services/cocoindex/
- [ ] `infra/nix/README.md` updated for new paths
- [ ] `infra/services/cocoindex/` docs updated
- [ ] `research/aegis-net-agentic-fabs/README.md` updated
- [ ] CLAUDE.md updated with new structure
- [ ] README.md updated with new structure
- [ ] No broken symlinks
- [ ] CI/CD pipelines updated for new paths
- [ ] Git history cleaned of large files (separate step, requires team coordination)

---

## Risk Mitigation

### Rollback

Tag created before starting:
```bash
git tag pre-reorg-2026-01-15
```

Revert if needed:
```bash
git reset --hard pre-reorg-2026-01-15
```

### Import Path Updates

After moving directories, search for broken imports:
```bash
# Python imports
rg "from (train|services|solana|aegis)" kernel/ apps/

# TypeScript imports
rg "from ['\"]@(train|services)" apps/ packages/

# Shell/config references
rg "(services|train|solana|aegis-nix)/" .mise.toml .gitignore *.md
```

### Submodule Handling

The URM submodule move requires:
```bash
git submodule sync
git submodule update --init --recursive
```
