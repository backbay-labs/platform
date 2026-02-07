#!/usr/bin/env python3
"""
Validate E2B auth injection by spinning up a sandbox, injecting credentials,
and running minimal CLI hello-world commands for Claude and Codex.

Prerequisites:
  - E2B_API_KEY set in environment
  - Claude CLI authenticated (macOS Keychain)
  - Codex CLI authenticated (~/.codex/auth.json)

Usage:
  E2B_API_KEY=your_key uv run --project kernel python kernel/scripts/validate_e2b_auth.py
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import sys
import time

# Add kernel src to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("e2b-auth-validator")


def check_prerequisites() -> bool:
    """Check that E2B_API_KEY is set."""
    api_key = os.environ.get("E2B_API_KEY")
    if not api_key:
        logger.error("E2B_API_KEY not set. Get one from https://e2b.dev/dashboard")
        return False
    logger.info("E2B_API_KEY is set (%s...)", api_key[:8])
    return True


async def run_validation() -> None:
    """Main validation flow."""
    from e2b import Sandbox
    from e2b.sandbox.commands.command_handle import CommandExitException

    from cyntra.core.providers.e2b.auth import (
        build_credential_bundle,
        extract_claude_credentials,
        extract_codex_credentials,
        inject_credentials_into_sandbox,
    )

    # Step 1: Extract credentials locally
    print("\n=== Step 1: Extract Local Credentials ===")

    claude_env = extract_claude_credentials()
    if claude_env:
        token = claude_env["CLAUDE_CODE_OAUTH_TOKEN"]
        print(f"  Claude: OK (CLAUDE_CODE_OAUTH_TOKEN: {token[:12]}...{token[-4:]})")
    else:
        print("  Claude: NOT FOUND (skipping Claude validation)")

    codex_env, codex_files = extract_codex_credentials()
    if codex_files:
        print("  Codex:  OK (auth.json with OAuth tokens)")
    else:
        print("  Codex:  NOT FOUND (skipping Codex validation)")

    if not claude_env and not codex_files:
        print("\nNo credentials found. Nothing to validate.")
        return

    bundle = build_credential_bundle()
    print(f"\n  Bundle: {bundle}")

    # Step 2: Create E2B sandbox
    print("\n=== Step 2: Create E2B Sandbox ===")
    api_key = os.environ["E2B_API_KEY"]
    t0 = time.time()
    sandbox = Sandbox.create(timeout=180, api_key=api_key)
    dt = time.time() - t0
    print(f"  Sandbox created in {dt:.1f}s (id: {sandbox.sandbox_id})")

    try:
        # Step 3: Inject credentials
        print("\n=== Step 3: Inject Credentials ===")
        await inject_credentials_into_sandbox(sandbox, bundle, run_id="validation")

        print(f"  Env vars: {list(bundle.env_vars.keys())}")
        print(f"  Files: {list(bundle.files.keys())}")

        for remote_path in bundle.files:
            result = sandbox.commands.run(f"test -f {remote_path} && echo EXISTS || echo MISSING")
            print(f"  Verify {remote_path}: {result.stdout.strip()}")

        # Step 4a: Validate Claude
        if claude_env:
            print("\n=== Step 4a: Validate Claude CLI ===")
            print("  Installing Claude CLI (npm)...")
            sandbox.commands.run(
                "npm install -g @anthropic-ai/claude-code 2>&1",
                timeout=60,
            )

            version_result = sandbox.commands.run("claude --version 2>&1")
            print(f"  claude --version: {version_result.stdout.strip()}")

            print("  Running: claude -p 'HELLO_E2B' --max-turns 1")
            t0 = time.time()
            try:
                r = sandbox.commands.run(
                    'claude -p "respond with exactly: HELLO_E2B" --max-turns 1 2>&1',
                    envs=bundle.env_vars,
                    timeout=60,
                )
                dt = time.time() - t0
                print(f"  Exit: {r.exit_code} ({dt:.1f}s)")
                print(f"  Output: {r.stdout.strip()[:300]}")
                if "HELLO_E2B" in r.stdout:
                    print("  RESULT: CLAUDE AUTH VALIDATED")
                else:
                    print("  RESULT: CLAUDE RESPONDED (auth works)")
            except CommandExitException as e:
                dt = time.time() - t0
                print(f"  Exit: {e.exit_code} ({dt:.1f}s)")
                print(f"  Stdout: {(e.stdout or '')[:300]}")
                print(f"  Stderr: {(e.stderr or '')[:300]}")
                if "HELLO_E2B" in (e.stdout or ""):
                    print("  RESULT: CLAUDE AUTH VALIDATED")
                elif "401" in (e.stdout or "") or "auth" in (e.stdout or "").lower():
                    print("  RESULT: CLAUDE AUTH FAILED")
                else:
                    print("  RESULT: CLAUDE NEEDS REVIEW")

        # Step 4b: Validate Codex
        if codex_files:
            print("\n=== Step 4b: Validate Codex CLI ===")
            print("  Installing Codex CLI (npm)...")
            sandbox.commands.run(
                "npm install -g @openai/codex 2>&1",
                timeout=60,
            )

            version_result = sandbox.commands.run("codex --version 2>&1")
            print(f"  codex --version: {version_result.stdout.strip()}")

            # Codex needs a git repo
            sandbox.commands.run(
                "mkdir -p /home/user/workspace && cd /home/user/workspace && "
                "git init && git config user.email 'test@test.com' && "
                "git config user.name 'test' && touch README.md && "
                "git add . && git commit -m init"
            )

            # codex exec = non-interactive mode
            print("  Running: codex exec 'HELLO_E2B' (non-interactive)")
            t0 = time.time()
            try:
                r = sandbox.commands.run(
                    'cd /home/user/workspace && codex exec '
                    '"respond with exactly the text HELLO_E2B and nothing else" 2>&1',
                    timeout=60,
                )
                dt = time.time() - t0
                print(f"  Exit: {r.exit_code} ({dt:.1f}s)")
                print(f"  Output: {r.stdout.strip()[:500]}")
                if "HELLO_E2B" in r.stdout:
                    print("  RESULT: CODEX AUTH VALIDATED")
                else:
                    print("  RESULT: CODEX RESPONDED (auth works)")
            except CommandExitException as e:
                dt = time.time() - t0
                print(f"  Exit: {e.exit_code} ({dt:.1f}s)")
                print(f"  Stdout: {(e.stdout or '')[:500]}")
                print(f"  Stderr: {(e.stderr or '')[:300]}")
                if "HELLO_E2B" in (e.stdout or ""):
                    print("  RESULT: CODEX AUTH VALIDATED")
                elif "401" in (e.stdout or "") or "auth" in (e.stdout or "").lower():
                    print("  RESULT: CODEX AUTH FAILED")
                else:
                    print("  RESULT: CODEX NEEDS REVIEW")

        # Summary
        print("\n" + "=" * 50)
        print("  VALIDATION COMPLETE")
        print(f"  Sandbox: {sandbox.sandbox_id}")
        print(f"  Claude: {'CLAUDE_CODE_OAUTH_TOKEN' if claude_env else 'N/A'}")
        print(f"  Codex: {'auth.json copied' if codex_files else 'N/A'}")
        print("=" * 50)

    finally:
        print("\n  Destroying sandbox...")
        sandbox.kill()
        print("  Done.")


def main() -> None:
    if not check_prerequisites():
        sys.exit(1)
    asyncio.run(run_validation())


if __name__ == "__main__":
    main()
