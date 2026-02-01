---
name: hushclaw-ws10-publishing
description: Publishing to crates.io, npm, PyPI and dev tooling setup
---

# Workstream 10: Publishing & Dev Tooling

Prepare for publishing to package registries and set up development tooling.

## Important: Existing Repository

**The hushclaw repo already exists at `../hushclaw`** (sibling directory to glia-fab).

## Objective

Make hushclaw installable from standard package registries and ensure consistent development experience.

## Deliverables

### 1. Development Tooling

**File:** `.rustfmt.toml`

```toml
edition = "2021"
max_width = 100
tab_spaces = 4
use_small_heuristics = "Default"
imports_granularity = "Crate"
group_imports = "StdExternalCrate"
```

**File:** `clippy.toml`

```toml
cognitive-complexity-threshold = 30
```

**File:** `.clippy.toml` (lints)

Create `Cargo.toml` workspace lint configuration:

```toml
[workspace.lints.clippy]
pedantic = "warn"
nursery = "warn"
unwrap_used = "deny"
expect_used = "deny"
```

**File:** `deny.toml`

```toml
[licenses]
allow = ["MIT", "Apache-2.0", "BSD-3-Clause", "ISC"]
confidence-threshold = 0.8

[bans]
multiple-versions = "warn"
wildcards = "deny"

[advisories]
vulnerability = "deny"
unmaintained = "warn"
```

**File:** `mise.toml`

```toml
[tools]
rust = "1.75"
node = "20"
python = "3.12"

[tasks.check]
run = "cargo check --workspace"

[tasks.test]
run = "cargo test --workspace"

[tasks.lint]
run = "cargo clippy --workspace -- -D warnings"
```

### 2. crates.io Publishing

**File:** `.github/workflows/release.yml`

```yaml
name: Release

on:
  push:
    tags: ['v*']

jobs:
  publish-crates:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: dtolnay/rust-toolchain@stable

      - name: Publish hush-core
        run: cargo publish -p hush-core
        env:
          CARGO_REGISTRY_TOKEN: ${{ secrets.CARGO_REGISTRY_TOKEN }}

      - name: Publish hush-proxy
        run: cargo publish -p hush-proxy

      - name: Publish hushclaw
        run: cargo publish -p hushclaw

      - name: Publish hush-cli
        run: cargo publish -p hush-cli
```

### 3. npm Publishing

**File:** `.github/workflows/release.yml` (add job)

```yaml
  publish-npm:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          registry-url: 'https://registry.npmjs.org'

      - name: Install wasm-pack
        run: cargo install wasm-pack

      - name: Build WASM
        run: cd crates/hush-wasm && wasm-pack build --target web

      - name: Publish @hushclaw/wasm
        run: cd crates/hush-wasm/pkg && npm publish --access public
        env:
          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}

      - name: Publish @hushclaw/openclaw
        run: cd packages/hushclaw-openclaw && npm publish --access public
```

### 4. PyPI Publishing

**File:** `.github/workflows/release.yml` (add job)

```yaml
  publish-pypi:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: '3.12'

      - name: Install build tools
        run: pip install build twine

      - name: Build package
        run: cd packages/hush-py && python -m build

      - name: Publish to PyPI
        run: twine upload packages/hush-py/dist/*
        env:
          TWINE_USERNAME: __token__
          TWINE_PASSWORD: ${{ secrets.PYPI_TOKEN }}
```

### 5. Homebrew Formula

**File:** `HomebrewFormula/hush.rb`

```ruby
class Hush < Formula
  desc "CLI for hushclaw security verification"
  homepage "https://github.com/hushclaw/hushclaw"
  url "https://github.com/hushclaw/hushclaw/archive/refs/tags/v0.1.0.tar.gz"
  sha256 "..."
  license "MIT"

  depends_on "rust" => :build

  def install
    system "cargo", "install", *std_cargo_args(path: "crates/hush-cli")
  end

  test do
    system "#{bin}/hush", "--version"
  end
end
```

### 6. GitHub Release Notes Template

**File:** `.github/release.yml`

```yaml
changelog:
  categories:
    - title: Breaking Changes
      labels: [breaking]
    - title: New Features
      labels: [enhancement]
    - title: Bug Fixes
      labels: [bug]
    - title: Documentation
      labels: [documentation]
```

### 7. Version Bumping

**File:** `scripts/bump-version.sh`

```bash
#!/bin/bash
VERSION=$1
# Update all Cargo.toml files
sed -i "s/^version = .*/version = \"$VERSION\"/" Cargo.toml
sed -i "s/^version = .*/version = \"$VERSION\"/" crates/*/Cargo.toml
# Update package.json files
npm version $VERSION --workspaces --no-git-tag-version
# Update pyproject.toml
sed -i "s/^version = .*/version = \"$VERSION\"/" packages/hush-py/pyproject.toml
```

## Required Workflow

Follow these superpowers skills in order:

1. **`/superpowers:writing-plans`** - Create detailed plan
2. **`/superpowers:subagent-driven-development`** - Execute with fast iteration
3. **`/superpowers:verification-before-completion`** - Verify CI workflows work

## Acceptance Criteria

- [ ] .rustfmt.toml, clippy.toml, deny.toml configured
- [ ] mise.toml with tool versions
- [ ] Release workflow publishes to crates.io
- [ ] Release workflow publishes to npm
- [ ] Release workflow publishes to PyPI
- [ ] Homebrew formula created
- [ ] Version bump script works
- [ ] GitHub release notes auto-generated
