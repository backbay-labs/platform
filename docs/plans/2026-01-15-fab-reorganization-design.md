# Fab Directory Reorganization Design

**Date:** 2026-01-15
**Status:** Proposed
**Author:** Connor + Claude

## Problem Statement

The `fab/` directory has grown to 24 top-level directories with unclear organization:
- **Clarity issue:** Hard to navigate and understand what lives where
- **Coupling issue:** Runtime Python code mixed with content configs

Current top-level directories:
```
fab/
├── assets/           ├── lookdev/          ├── terraform/
├── backbay-imperium/ ├── materials/        ├── test_assets/
├── blender/          ├── meshes/           ├── themes/
├── ci/               ├── outora-library/   ├── units/
├── cinematics/       ├── regression/       ├── universes/
├── dojo/             ├── runpod/           ├── vault/
├── gates/            ├── templates/        ├── workflows/
├── godot/            └── ideas/            └── worlds/
```

## Design Principles

1. **fab/ is content** - Configs and assets that the kernel *reads*
2. **No kernel-imported Python in fab/** - Python that kernel imports lives in `kernel/src/cyntra/fab/`
3. **Content scripts are OK** - Blender stage scripts (`worlds/*/blender/stages/`) stay with their projects; they're executed by Blender, not imported by kernel
4. **Separate concerns move out** - Blockchain contracts → standalone package
5. **Group by purpose** - pipeline configs, reusable library, specific projects, test fixtures

## Proposed Structure

### fab/ (Content Root)

```
fab/
├── pipeline/                    # Configs that drive generation
│   ├── gates/                   # Quality validation configs (22 YAML files)
│   ├── themes/                  # Visual style specifications (3 themes)
│   ├── workflows/               # ComfyUI workflow templates
│   │   └── comfyui/
│   └── terraform/               # Terrain pipeline configs
│       ├── gates/               # Terraform-specific quality gates
│       └── worlds/              # Terraform world definitions
│
├── library/                     # Reusable assets & templates
│   ├── assets/                  # Binary storage (textures, renders, HDRIs)
│   ├── godot/                   # Godot integration template + CONTRACT.md
│   ├── lookdev/                 # Blender scenes, camera rigs, HDRIs
│   │   ├── scenes/
│   │   ├── rigs/
│   │   └── hdris/
│   ├── materials/               # PBR material library
│   ├── meshes/                  # Mesh asset library
│   ├── templates/               # Vetted base assets (car/, etc.)
│   ├── terraform/               # Terrain brushpacks & assets
│   │   ├── brushpacks/
│   │   └── materials/
│   └── vault/                   # Curated Godot addons (immutable, SHA256-pinned)
│
├── projects/                    # Specific worlds & games
│   ├── backbay-imperium/        # 4X strategy game pipeline
│   ├── outora-library/          # Gothic library world (merged with worlds/outora_library)
│   ├── home_realm/              # Flattened from worlds/
│   ├── dark_dungeon/            # Flattened from worlds/
│   ├── enchanted_forest/        # Flattened from worlds/
│   ├── ... (other worlds)
│   ├── universes/               # Game universe bibles
│   │   └── shadow_realm/
│   ├── cinematics/              # Cutscene sequences
│   ├── ideas/                   # Brainstorm docs
│   └── units/                   # Game unit definitions
│
└── test/                        # Test fixtures & calibration
    ├── fixtures/                # Test assets (simple_car.glb, etc.)
    └── regression/              # Gate calibration dataset
        ├── assets/
        │   ├── good/
        │   ├── bad/
        │   └── edge/
        └── golden_renders/
```

### Project Structure Convention

Each project under `fab/projects/<id>/` follows a consistent structure:
```
fab/projects/<project-id>/
├── world.yaml                   # Pipeline configuration
├── genome.yaml                  # Prompt genome (optional)
├── gameplay.yaml                # Gameplay mechanics (optional)
├── assets/                      # Project-specific assets
├── blender/
│   ├── stages/                  # Blender pipeline scripts (content scripts, not kernel-imported)
│   └── template.blend
├── godot/                       # Godot integration overlay
│   ├── scenes/
│   └── scripts/
└── dialogue/                    # NPC dialogue trees (optional)
```

This flattens `fab/worlds/` into `fab/projects/`, eliminating the split-brain between `fab/outora-library/` and `fab/worlds/outora_library/`.

### kernel/src/cyntra/fab/ (Runtime Code)

The kernel already has `kernel/src/cyntra/fab/infra/` with `config/`, `logging/`, `storage/`. Add deployment infra separately:

```
kernel/src/cyntra/fab/
├── __init__.py
├── ... (existing fab runtime: gate.py, world.py, etc.)
├── infra/                       # Existing: config/, logging/, storage/
│   └── ...
└── deploy/                      # NEW: deployment & tooling (moved from fab/)
    ├── __init__.py
    ├── blender/                 # Blender repair scripts
    │   └── repairs/
    │       ├── auto_uv.py
    │       ├── fix_normals.py
    │       ├── remove_degenerates.py
    │       └── make_watertight.py
    ├── ci/                      # CI/CD configs
    │   └── Dockerfile.blender
    ├── runpod/                  # GPU infrastructure
    │   └── blender/
    └── terraform/               # Terraform tooling (moved from fab/terraform/tools/)
        ├── generate_stamps.py
        └── blender/
            └── terraform_addon.py
```

### packages/bb-dojo/ (Blockchain Package)

```
packages/bb-dojo/                # Starknet asset registry contracts
├── README.md
├── Scarb.toml                   # Cairo package manifest
├── scripts/
│   ├── build.sh
│   └── test.sh
└── src/
    └── ... (Cairo contracts)
```

**Build/Test Integration:**
- Uses Scarb (Cairo package manager), independent of TS workspace
- Can be built standalone: `cd packages/bb-dojo && scarb build`
- Tests run via: `scarb test` or `scripts/test.sh`
- Consider adding to root `mise.toml` tasks for unified DX

## Migration Map

### Pipeline Configs
| Current | New | Notes |
|---------|-----|-------|
| `fab/gates/` | `fab/pipeline/gates/` | |
| `fab/themes/` | `fab/pipeline/themes/` | |
| `fab/workflows/` | `fab/pipeline/workflows/` | |
| `fab/terraform/gates/` | `fab/pipeline/terraform/gates/` | Split from terraform/ |
| `fab/terraform/worlds/` | `fab/pipeline/terraform/worlds/` | Split from terraform/ |

### Library Assets
| Current | New | Notes |
|---------|-----|-------|
| `fab/assets/` | `fab/library/assets/` | |
| `fab/godot/` | `fab/library/godot/` | |
| `fab/lookdev/` | `fab/library/lookdev/` | |
| `fab/materials/` | `fab/library/materials/` | |
| `fab/meshes/` | `fab/library/meshes/` | |
| `fab/templates/` | `fab/library/templates/` | |
| `fab/terraform/brushpacks/` | `fab/library/terraform/brushpacks/` | Split from terraform/ |
| `fab/terraform/materials/` | `fab/library/terraform/materials/` | Split from terraform/ |
| `fab/vault/` | `fab/library/vault/` | |

### Projects (Flattened)
| Current | New | Notes |
|---------|-----|-------|
| `fab/backbay-imperium/` | `fab/projects/backbay-imperium/` | |
| `fab/outora-library/` | `fab/projects/outora-library/` | Merge with worlds/outora_library |
| `fab/worlds/outora_library/` | (merged above) | Deduplicated |
| `fab/worlds/home_realm/` | `fab/projects/home_realm/` | Flattened |
| `fab/worlds/dark_dungeon/` | `fab/projects/dark_dungeon/` | Flattened |
| `fab/worlds/<name>/` | `fab/projects/<name>/` | Flattened |
| `fab/worlds/_shared/` | `fab/library/shared/` | Shared assets → library |
| `fab/universes/` | `fab/projects/universes/` | |
| `fab/cinematics/` | `fab/projects/cinematics/` | |
| `fab/ideas/` | `fab/projects/ideas/` | |
| `fab/units/` | `fab/projects/units/` | |

### Test Fixtures
| Current | New | Notes |
|---------|-----|-------|
| `fab/test_assets/` | `fab/test/fixtures/` | |
| `fab/regression/` | `fab/test/regression/` | |

### Infrastructure → Kernel
| Current | New | Notes |
|---------|-----|-------|
| `fab/blender/` | `kernel/src/cyntra/fab/deploy/blender/` | |
| `fab/ci/` | `kernel/src/cyntra/fab/deploy/ci/` | |
| `fab/runpod/` | `kernel/src/cyntra/fab/deploy/runpod/` | |
| `fab/terraform/tools/` | `kernel/src/cyntra/fab/deploy/terraform/` | Split from terraform/ |

### Extracted Package
| Current | New | Notes |
|---------|-----|-------|
| `fab/dojo/` | `packages/bb-dojo/` | Standalone Cairo package |

## Compatibility Layer

Path churn is the biggest migration risk. Many files hardcode `fab/gates`, `fab/lookdev`, `fab/worlds`, etc.

### API Surface (Stable Paths)

During migration, these paths MUST remain accessible (via symlinks or resolver):
- `fab/gates/` → clients expect gate configs here
- `fab/lookdev/` → referenced by gate YAMLs
- `fab/worlds/<name>/` → referenced by kernel world runner
- `fab/themes/` → referenced by theme system

### FabPaths Resolver

Add a path resolver in kernel that abstracts the physical layout:

```python
# kernel/src/cyntra/fab/paths.py
from pathlib import Path

FAB_ROOT = Path(__file__).parent.parent.parent.parent.parent / "fab"

class FabPaths:
    """Canonical paths for fab content. Use this instead of hardcoding."""

    @staticmethod
    def gates() -> Path:
        return FAB_ROOT / "pipeline" / "gates"

    @staticmethod
    def themes() -> Path:
        return FAB_ROOT / "pipeline" / "themes"

    @staticmethod
    def lookdev() -> Path:
        return FAB_ROOT / "library" / "lookdev"

    @staticmethod
    def project(name: str) -> Path:
        return FAB_ROOT / "projects" / name

    # Legacy aliases (deprecation warnings)
    @staticmethod
    def worlds(name: str) -> Path:
        import warnings
        warnings.warn("FabPaths.worlds() is deprecated, use FabPaths.project()", DeprecationWarning)
        return FabPaths.project(name)
```

### Symlink Strategy

For the transition period, create symlinks at old locations:
```bash
# After moving, create symlinks for backwards compatibility
ln -s fab/pipeline/gates fab/gates
ln -s fab/library/lookdev fab/lookdev
ln -s fab/projects fab/worlds  # or per-project symlinks
```

Remove symlinks in a later cleanup phase once all references are updated.

## Outora Workspace Membership

`fab/outora-library/` is currently a uv workspace member (referenced in root `pyproject.toml`):
```toml
# pyproject.toml
members = [
    "fab/outora-library",
    ...
]
```

Moving to `fab/projects/outora-library/` requires:
1. Update `pyproject.toml` workspace member path
2. Verify any `import outora` statements still resolve
3. Run `uv sync` to regenerate lockfile

## Implementation Steps

### Phase 1: Create Structure & Symlinks
1. Create new directory structure under fab/
2. Move content directories
3. Create symlinks at old locations for compatibility
4. Update `pyproject.toml` workspace member for outora

### Phase 2: Add FabPaths Resolver
1. Create `kernel/src/cyntra/fab/paths.py`
2. Update kernel code to use `FabPaths` instead of hardcoded paths
3. Add deprecation warnings for legacy path usage

### Phase 3: Move Infrastructure
1. Create `kernel/src/cyntra/fab/deploy/`
2. Move `fab/blender/`, `fab/ci/`, `fab/runpod/`, `fab/terraform/tools/`
3. Update any imports/references

### Phase 4: Extract Dojo
1. Create `packages/bb-dojo/`
2. Move `fab/dojo/` contents
3. Add Scarb.toml and build scripts
4. Add mise tasks for build/test

### Phase 5: Update References
1. Search for all fab/ path references
2. Update paths in Python code to use FabPaths
3. Update paths in YAML configs
4. Update documentation (CLAUDE.md, READMEs)

### Phase 6: Cleanup
1. Remove symlinks (after verifying no remaining references)
2. Remove empty directories
3. Run full test suite

## Files to Update

Search for hardcoded fab/ paths in:
- `kernel/src/cyntra/fab/*.py` - Python runtime
- `fab/**/world.yaml` - World configs referencing gates/lookdev
- `fab/**/gate_*.yaml` - Gates referencing lookdev scenes
- `.claude/skills/` - Any skill referencing fab paths
- `CLAUDE.md` - Documentation
- `pyproject.toml` - Workspace members

Key grep patterns:
```bash
rg "fab/gates" --type py --type yaml
rg "fab/lookdev" --type py --type yaml
rg "fab/worlds" --type py --type yaml
rg "fab/themes" --type py --type yaml
```

## Open Questions

1. **Merge strategy for outora:** `fab/outora-library/` has different structure than `fab/worlds/outora_library/`. Need to audit both and merge carefully, keeping the richer version.

2. **Shared assets:** `fab/worlds/_shared/` contains cross-project assets. Should this go to `fab/library/shared/` or stay as `fab/projects/_shared/`?
   - **Recommendation:** `fab/library/shared/` - if it's shared across projects, it's library content

## Success Criteria

- [ ] fab/ has 4 top-level directories (pipeline/, library/, projects/, test/)
- [ ] No kernel-imported Python in fab/ (content scripts in projects/ are OK)
- [ ] FabPaths resolver in place with deprecation warnings for legacy access
- [ ] Symlinks provide backwards compatibility during transition
- [ ] `pyproject.toml` updated for outora workspace membership
- [ ] `packages/bb-dojo/` builds and tests independently
- [ ] All kernel tests pass after migration
- [ ] Documentation updated (CLAUDE.md, READMEs)
