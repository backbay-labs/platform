# Fab Reorganization - Agent Handoff

Execute the fab/ directory reorganization per `docs/plans/2026-01-15-fab-reorganization-design.md`.

## Task

Reorganize fab/ from 24 flat directories into 4 purpose-based groups.

## Steps

1. **Create new structure:**
   ```
   fab/pipeline/
   fab/library/
   fab/projects/
   fab/test/
   ```

2. **Move directories per the Migration Map in the design doc.** Key moves:
   - `fab/gates/` → `fab/pipeline/gates/`
   - `fab/themes/` → `fab/pipeline/themes/`
   - `fab/workflows/` → `fab/pipeline/workflows/`
   - `fab/lookdev/` → `fab/library/lookdev/`
   - `fab/vault/` → `fab/library/vault/`
   - `fab/materials/`, `fab/meshes/`, `fab/templates/`, `fab/assets/`, `fab/godot/` → `fab/library/`
   - `fab/worlds/*` → `fab/projects/` (flatten, don't nest under worlds/)
   - `fab/backbay-imperium/`, `fab/outora-library/` → `fab/projects/`
   - `fab/test_assets/` → `fab/test/fixtures/`
   - `fab/regression/` → `fab/test/regression/`
   - `fab/worlds/_shared/` → `fab/library/shared/`

3. **Split terraform/:**
   - `fab/terraform/gates/` → `fab/pipeline/terraform/gates/`
   - `fab/terraform/worlds/` → `fab/pipeline/terraform/worlds/`
   - `fab/terraform/brushpacks/` → `fab/library/terraform/brushpacks/`
   - `fab/terraform/materials/` → `fab/library/terraform/materials/`
   - `fab/terraform/tools/` → `kernel/src/cyntra/fab/deploy/terraform/`

4. **Move infra to kernel:**
   - `fab/blender/` → `kernel/src/cyntra/fab/deploy/blender/`
   - `fab/ci/` → `kernel/src/cyntra/fab/deploy/ci/`
   - `fab/runpod/` → `kernel/src/cyntra/fab/deploy/runpod/`

5. **Extract dojo:**
   - `fab/dojo/` → `packages/bb-dojo/`

6. **Create compatibility symlinks:**
   ```bash
   ln -s pipeline/gates fab/gates
   ln -s library/lookdev fab/lookdev
   ln -s pipeline/themes fab/themes
   ```

7. **Update pyproject.toml:** Change workspace member from `fab/outora-library` to `fab/projects/outora-library`

8. **Merge outora duplication:** If both `fab/outora-library/` and `fab/worlds/outora_library/` exist, merge into single `fab/projects/outora-library/`

9. **Run tests** to verify nothing broke

10. **Commit** with message: `refactor(fab): reorganize into pipeline/library/projects/test structure`

## Constraints

- Do NOT modify Python code logic, only move files
- Do NOT delete the compatibility symlinks
- Keep content scripts (e.g., `projects/*/blender/stages/*.py`) with their projects
