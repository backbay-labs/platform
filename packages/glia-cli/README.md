# glia-cli

Terminal UI for managing moon dev servers (web + bff) without juggling flags.

## Install

```bash
cd /Users/connor/Medica/segrada-medica
bun install
cd packages/glia-cli
bun run build
bun link
```

Now `glia` will be available in your shell (uses the workspace toolchain).

## Usage

From the repo root:

```bash
glia
```

Key bindings:
- `w` — start/stop web dev (`moon run --no-actions web:dev`)
- `b` — start/stop bff dev (`moon run --no-actions bff:dev`)
- `l` or `Tab` — switch focused log pane
- `Enter` — restart the focused task
- Layout toggle: `p` (single pane vs split view)
- Scroll logs: `↑/↓`, `PageUp/PageDown`, `g` top, `G` bottom
- Selection: `s` toggle selection range, cursor moves extend range
- Copy: `c` copies current line or active selection (toast shown)
- Search: `/` start typing, `Enter` confirm, `n/N` next/prev match, `Esc` cancels input
- `q` or `Esc` — quit (stops tasks when no selection/search input active)

Panels show status, pid, and last error. Logs stream the latest lines for the focused task (web or bff).

## Notes

- Defaults skip moon setup actions to avoid repeated `bun install` churn. Run a manual `bun install` in the repo root first if dependencies changed.
- If you prefer a clean exit, press `q` to stop both tasks gracefully. Pressing `Ctrl+C` is also respected.

