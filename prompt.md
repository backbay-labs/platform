ultrathink

# Task: Aegis Code Review Fixes

## Context
- Issue: aegis-fixes
- Workcell: wc-aegis-fixes-20260124T085241Z
- Branch: wc/aegis-fixes/wc-aegis-fixes-20260124T085241Z
- Toolchain: claude
- Model: claude-opus-4-5-20251101

## Security Policy
- Egress: open
- Write roots: ./
- On violation: escalate

## Execution Guidelines
- Start by stating a short plan (3–6 bullets) before making edits.
- Satisfy the acceptance criteria and keep changes minimal.
- Prefer root-cause fixes; avoid unrelated refactors and drive-by formatting.
- Respect forbidden paths exactly (do not modify them).
- Prefer ripgrep (`rg`) for search; keep commands deterministic and repo-local.
- Run the listed quality gates before finishing; if a gate can't be run, explain why and give the exact command(s) to run.
- Finish with a concise summary of changes, key files touched, and any follow-up steps.

## Learned Context
*From previous executions in this codebase:*

### Successful Approaches
- Gate 'max-diff-size' passed
- Gate 'secret-detection' passed
- Gate 'test' passed
- Gate 'max-diff-size' passed
- Gate 'secret-detection' passed

## Description
No description provided.

## Quality Gates (must all pass)
- test: `pytest`
- typecheck: `mypy .`
- lint: `ruff check .`
- max-diff-size: type=diff-check
- secret-detection: type=diff-check

## Completion Checklist
- [ ] Acceptance criteria satisfied
- [ ] Forbidden paths respected
- [ ] Quality gates run (or commands provided)
- [ ] Clear summary + next steps
