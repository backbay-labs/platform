# RFC: Workcell Templates & Cockpit Architecture

## Problem Statement

Workcells are currently full git worktrees of the monorepo. This is problematic:

1. **Context pollution**: Agent sees entire codebase, not just relevant parts
2. **Token waste**: Reading/searching irrelevant files burns context
3. **Security**: Secrets may leak across task boundaries
4. **No modularity**: Users can't easily fork/customize subsets

## Proposed Solution: Layered Architecture

```
┌─────────────────────────────────────────────────────────┐
│  Cockpit (user-facing unit)                             │
│  - Workcell template                                    │
│  - Skill network                                        │
│  - Knowledge base                                       │
│  - Optional UI                                          │
└─────────────────────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│  Workcell Template (defines workspace composition)      │
│  - Sparse checkout paths                                │
│  - Symlinked read-only refs                             │
│  - Secret injection rules                               │
│  - Setup commands                                       │
└─────────────────────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────┐
│  Workcell Instance (ephemeral workspace)                │
│  - Scoped filesystem                                    │
│  - Injected secrets (env only, not files)               │
│  - Task-specific context                                │
└─────────────────────────────────────────────────────────┘
```

## Workcell Templates

Templates define what goes into a workcell. Stored in `.cyntra/workcell-templates/`.

### Example: fab-asset.yaml

```yaml
id: fab-asset
description: "Fab asset generation and quality gating"

# Git sparse checkout (primary mechanism)
sparse_checkout:
  - fab/gates/
  - fab/lookdev/
  - fab/worlds/
  - fab/critics/
  - kernel/src/cyntra/fab/
  - docs/fab-*.md
  - docs/architecture/fab-*.md

# Large directories: symlink instead of copy (read-only)
symlinks:
  - path: fab/outora-library/
    target: ${REPO_ROOT}/fab/outora-library/
  - path: fab/vault/
    target: ${REPO_ROOT}/fab/vault/

# Secrets to inject (runtime only, never written to disk)
secrets:
  source: env  # or: vault, keychain, file
  inject:
    - ANTHROPIC_API_KEY
    - REPLICATE_API_TOKEN
    - RUNPOD_API_KEY

# Setup commands run after workcell creation
setup:
  - pip install -e kernel/[fab] --quiet
  - mise trust && mise install

# Agent context injection
context:
  # Task-specific CLAUDE.md (merged with base)
  claude_md: |
    You are working in a fab asset workcell.
    Focus on: fab/gates/, fab/lookdev/, kernel/src/cyntra/fab/

    Key docs:
    - docs/fab-godot-marker-contract.md
    - docs/fab-gate-configs.md

    Do NOT modify: apps/, crates/, train/

  # Files to inject into context at start
  inject_files:
    - docs/fab-godot-marker-contract.md
```

### Example: kernel-dev.yaml

```yaml
id: kernel-dev
description: "Kernel development and testing"

sparse_checkout:
  - kernel/
  - crates/cyntra-kernel/
  - docs/kernel-*.md
  - .cyntra/config.yaml
  - pyproject.toml

secrets:
  source: env
  inject:
    - ANTHROPIC_API_KEY
    - OPENAI_API_KEY

setup:
  - pip install -e kernel/[dev] --quiet
  - cd crates && cargo build --release

context:
  claude_md: |
    You are working in the kernel development workcell.
    Focus on: kernel/src/cyntra/, crates/cyntra-kernel/

    Run tests with: pytest kernel/tests/ -v
    Run type checks: mypy kernel/src/cyntra/
```

### Example: app-desktop.yaml

```yaml
id: app-desktop
description: "Desktop app (Tauri + React) development"

sparse_checkout:
  - apps/desktop/
  - docs/desktop-*.md

secrets:
  source: env
  inject: []  # No secrets needed for frontend

setup:
  - cd apps/desktop && bun install

context:
  claude_md: |
    You are working on the desktop app (Mission Control).
    Tech stack: Tauri 2.0, React, TypeScript, Bun

    Dev server: bun run tauri dev
    Build: bun run tauri build
```

## Cockpits

A cockpit is a user-facing bundle that includes:
- Workcell template
- Skill network (which skills are available)
- Knowledge base (learned context)
- Optional UI components

### Example: fab-studio cockpit

```yaml
# cockpits/fab-studio/cockpit.yaml
id: fab-studio
name: "Fab Studio"
description: "Complete 3D asset pipeline from concept to playable"

# Base workcell template
workcell_template: fab-asset

# Skills available in this cockpit
skills:
  core:
    - fab-gate-evaluator
    - blender-deterministic-render
    - godot-integration-validator
    - lookdev-render-harness
  optional:
    - sverchok-scaffold-generator
    - material-library-sampler

# Knowledge base paths (merged into context)
knowledge:
  - .cyntra/learned_context/fab/
  - cockpits/fab-studio/learned_context/

# Routing rules for this cockpit
routing:
  default_toolchain: claude
  speculation:
    enabled: true
    threshold: medium  # speculate on medium+ risk

# Optional: UI configuration
ui:
  type: none  # or: tauri, web, cli
```

### Cockpit Commands

```bash
# List available cockpits
cyntra cockpit list

# Create workcell from cockpit
cyntra cockpit enter fab-studio

# Fork a cockpit to customize
cyntra cockpit fork fab-studio my-fab-studio

# Share a cockpit
cyntra cockpit publish my-fab-studio
```

## Secret Management

Secrets are NEVER written to workcell filesystems.

### Secret Injection Flow

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│  Secret Source  │────▶│  Secret Manager  │────▶│  Workcell Env   │
│  (env/vault/    │     │  (kernel)        │     │  (runtime only) │
│   keychain)     │     │                  │     │                 │
└─────────────────┘     └──────────────────┘     └─────────────────┘
```

### Implementation

```python
class WorkcellSecretManager:
    """Injects secrets into workcell environment without writing to disk."""

    def __init__(self, source: Literal["env", "vault", "keychain"] = "env"):
        self.source = source

    def load_secrets(self, keys: list[str]) -> dict[str, str]:
        """Load secrets from source backend."""
        if self.source == "env":
            return {k: os.environ.get(k, "") for k in keys if os.environ.get(k)}
        elif self.source == "vault":
            return self._load_from_vault(keys)
        elif self.source == "keychain":
            return self._load_from_keychain(keys)

    def inject(self, workcell: Workcell, template: WorkcellTemplate) -> None:
        """Inject secrets into workcell environment."""
        secrets = self.load_secrets(template.secrets.inject)

        # Inject into process environment, not filesystem
        workcell.env.update(secrets)

        # Audit log
        logger.info(
            "secrets_injected",
            workcell_id=workcell.id,
            keys=list(secrets.keys()),
            source=self.source,
        )
```

## Implementation Plan

### Phase 1: Workcell Templates (Week 1)

1. Create schema for workcell templates
2. Implement sparse checkout in workcell creation
3. Add symlink support for large directories
4. Create initial templates: `kernel-dev`, `fab-asset`, `app-desktop`

### Phase 2: Secret Management (Week 1-2)

1. Implement `WorkcellSecretManager`
2. Add secret injection to workcell lifecycle
3. Audit logging for secret access
4. Never write secrets to workcell filesystem

### Phase 3: Cockpit Framework (Week 2-3)

1. Define cockpit schema
2. Implement cockpit CLI commands
3. Create initial cockpits: `fab-studio`, `kernel-dev`
4. Add cockpit fork/customize workflow

### Phase 4: Knowledge Isolation (Week 3-4)

1. Per-cockpit `learned_context/` directories
2. Skill network scoping
3. Memory consolidation respects cockpit boundaries
4. Cross-cockpit knowledge sharing (opt-in)

## Migration Path

1. **Existing workcells**: Continue to work (full repo mode)
2. **New workcells**: Can specify `--template fab-asset`
3. **Gradual adoption**: Templates are optional, not required
4. **Cockpits**: Higher-level abstraction, built on templates

## Open Questions

1. **Partial commits**: If workcell has sparse checkout, how do we handle commits that touch files outside the checkout?
   - Option A: Fail the commit, expand checkout
   - Option B: Warn and allow (git handles it)
   - Option C: Require full checkout for commits

2. **Template inheritance**: Should templates be able to extend other templates?
   - `fab-playtest` extends `fab-asset` + adds playtest paths

3. **Dynamic context**: Should the visible paths change based on task progress?
   - Start with fab/, expand to include apps/ if integration needed

4. **Cockpit marketplace**: How do users discover/share cockpits?
   - GitHub repos? npm-style registry? Local filesystem?
