---
name: hushclaw-ws16-devops-polish
description: Add Dependabot, Docker Compose example, fix Homebrew SHA, complete SNI extraction
---

# Workstream 16: DevOps Polish

Add remaining DevOps and infrastructure polish items.

## Important: Existing Repository

**The hushclaw repo already exists at `../hushclaw`** (sibling directory to glia-fab).

## Priority

- Homebrew SHA256: **P0** (placeholder needs fixing)
- Dependabot: **P2**
- Docker Compose: **P2**
- SNI extraction: **P2**

## Current State

- Homebrew formula has placeholder SHA256
- No Dependabot configuration
- No Docker Compose example
- SNI extraction in hush-proxy is stub only

## Deliverables

### 1. Fix Homebrew Formula

**File:** `HomebrewFormula/hush.rb`

The SHA256 must be updated when a release is created. Add documentation:

```ruby
class Hush < Formula
  desc "CLI for hushclaw security verification"
  homepage "https://github.com/hushclaw/hushclaw"
  # SHA256 is automatically updated by release workflow
  # To get SHA256 manually: curl -sL <url> | shasum -a 256
  url "https://github.com/hushclaw/hushclaw/archive/refs/tags/v0.1.0.tar.gz"
  sha256 "UPDATE_ON_RELEASE"
  license "MIT"
  head "https://github.com/hushclaw/hushclaw.git", branch: "main"

  depends_on "rust" => :build

  def install
    system "cargo", "install", *std_cargo_args(path: "crates/hush-cli")

    # Generate shell completions
    generate_completions_from_executable(bin/"hush", "completions")
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/hush --version")

    # Test basic functionality
    system bin/"hush", "policy", "list"
  end
end
```

**File:** `.github/workflows/release.yml` (add step)

```yaml
  update-homebrew:
    name: Update Homebrew Formula
    runs-on: ubuntu-latest
    needs: [create-release]
    steps:
      - uses: actions/checkout@v4

      - name: Calculate SHA256
        id: sha
        run: |
          VERSION=${GITHUB_REF#refs/tags/v}
          URL="https://github.com/hushclaw/hushclaw/archive/refs/tags/v${VERSION}.tar.gz"
          SHA=$(curl -sL "$URL" | shasum -a 256 | cut -d' ' -f1)
          echo "sha256=$SHA" >> $GITHUB_OUTPUT
          echo "version=$VERSION" >> $GITHUB_OUTPUT

      - name: Update formula
        run: |
          sed -i "s|url \".*\"|url \"https://github.com/hushclaw/hushclaw/archive/refs/tags/v${{ steps.sha.outputs.version }}.tar.gz\"|" HomebrewFormula/hush.rb
          sed -i "s|sha256 \".*\"|sha256 \"${{ steps.sha.outputs.sha256 }}\"|" HomebrewFormula/hush.rb

      - name: Commit and push
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "github-actions[bot]@users.noreply.github.com"
          git add HomebrewFormula/hush.rb
          git commit -m "chore: update Homebrew formula for v${{ steps.sha.outputs.version }}"
          git push
```

### 2. Dependabot Configuration

**File:** `.github/dependabot.yml`

```yaml
version: 2
updates:
  # Rust dependencies
  - package-ecosystem: "cargo"
    directory: "/"
    schedule:
      interval: "weekly"
      day: "monday"
    open-pull-requests-limit: 10
    groups:
      rust-minor:
        patterns:
          - "*"
        update-types:
          - "minor"
          - "patch"
    ignore:
      # Ignore major version updates (review manually)
      - dependency-name: "*"
        update-types: ["version-update:semver-major"]

  # npm dependencies (OpenClaw plugin)
  - package-ecosystem: "npm"
    directory: "/packages/hushclaw-openclaw"
    schedule:
      interval: "weekly"
    open-pull-requests-limit: 5

  # Python dependencies
  - package-ecosystem: "pip"
    directory: "/packages/hush-py"
    schedule:
      interval: "weekly"
    open-pull-requests-limit: 5

  # GitHub Actions
  - package-ecosystem: "github-actions"
    directory: "/"
    schedule:
      interval: "weekly"
    open-pull-requests-limit: 5
```

### 3. Docker Compose Example

**File:** `examples/docker-compose/docker-compose.yml`

```yaml
version: '3.8'

services:
  hushd:
    build:
      context: ../..
      dockerfile: Dockerfile.hushd
    ports:
      - "8080:8080"
    volumes:
      - ./policy.yaml:/etc/hushd/policy.yaml:ro
      - ./config.yaml:/etc/hushd/config.yaml:ro
      - hushd-data:/var/lib/hushd
    environment:
      - HUSHD_LOG_LEVEL=info
      - HUSHD_API_KEY=${HUSHD_API_KEY:-changeme}
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:8080/health"]
      interval: 30s
      timeout: 10s
      retries: 3
    restart: unless-stopped

volumes:
  hushd-data:
```

**File:** `examples/docker-compose/config.yaml`

```yaml
listen: "0.0.0.0:8080"
policy_path: "/etc/hushd/policy.yaml"
audit_db: "/var/lib/hushd/audit.db"
log_level: "info"

auth:
  enabled: true
  api_keys:
    - name: "default"
      key: "${HUSHD_API_KEY}"
      scopes: ["check", "read"]
```

**File:** `examples/docker-compose/policy.yaml`

```yaml
version: "1.0"
name: "docker-example"

guards:
  forbidden_path:
    enabled: true
    patterns:
      - "/etc/shadow"
      - "/etc/passwd"
      - "**/.ssh/**"
      - "**/.aws/**"

  egress_allowlist:
    enabled: true
    allowed_domains:
      - "*.github.com"
      - "api.anthropic.com"
      - "registry.npmjs.org"

  secret_leak:
    enabled: true

settings:
  fail_fast: true
  audit_all: true
```

**File:** `examples/docker-compose/README.md`

```markdown
# Docker Compose Example

Run hushd locally with Docker Compose.

## Quick Start

```bash
# Set API key
export HUSHD_API_KEY=$(openssl rand -hex 32)

# Start
docker-compose up -d

# Check health
curl http://localhost:8080/health

# Test policy check
curl -X POST http://localhost:8080/api/v1/check \
  -H "Authorization: Bearer $HUSHD_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"action": "file_access", "path": "/tmp/test.txt"}'
```

## Configuration

- `config.yaml` - Daemon configuration
- `policy.yaml` - Security policy

## Volumes

- `hushd-data` - Persists audit database
```

### 4. SNI Extraction

**File:** `crates/hush-proxy/src/sni.rs`

```rust
//! TLS SNI (Server Name Indication) extraction.

/// Extract SNI hostname from TLS ClientHello.
///
/// This parses the first few bytes of a TLS handshake to find
/// the SNI extension, which contains the requested hostname.
pub fn extract_sni(data: &[u8]) -> Option<String> {
    // Minimum TLS record: 5 byte header + 1 byte content
    if data.len() < 6 {
        return None;
    }

    // Check TLS record header
    // Content type 22 = Handshake
    if data[0] != 22 {
        return None;
    }

    // Version (TLS 1.0 = 0x0301, TLS 1.2 = 0x0303)
    let version = u16::from_be_bytes([data[1], data[2]]);
    if version < 0x0301 || version > 0x0304 {
        return None;
    }

    // Record length
    let record_len = u16::from_be_bytes([data[3], data[4]]) as usize;
    if data.len() < 5 + record_len {
        return None;
    }

    let handshake = &data[5..5 + record_len];

    // Handshake type 1 = ClientHello
    if handshake.is_empty() || handshake[0] != 1 {
        return None;
    }

    // Parse ClientHello
    parse_client_hello(&handshake[4..])
}

fn parse_client_hello(data: &[u8]) -> Option<String> {
    let mut offset = 0;

    // Skip version (2 bytes)
    offset += 2;

    // Skip random (32 bytes)
    offset += 32;

    if offset >= data.len() {
        return None;
    }

    // Skip session ID
    let session_len = data[offset] as usize;
    offset += 1 + session_len;

    if offset + 2 > data.len() {
        return None;
    }

    // Skip cipher suites
    let cipher_len = u16::from_be_bytes([data[offset], data[offset + 1]]) as usize;
    offset += 2 + cipher_len;

    if offset >= data.len() {
        return None;
    }

    // Skip compression methods
    let comp_len = data[offset] as usize;
    offset += 1 + comp_len;

    if offset + 2 > data.len() {
        return None;
    }

    // Extensions length
    let ext_len = u16::from_be_bytes([data[offset], data[offset + 1]]) as usize;
    offset += 2;

    let ext_end = offset + ext_len;
    if ext_end > data.len() {
        return None;
    }

    // Parse extensions
    while offset + 4 <= ext_end {
        let ext_type = u16::from_be_bytes([data[offset], data[offset + 1]]);
        let ext_data_len = u16::from_be_bytes([data[offset + 2], data[offset + 3]]) as usize;
        offset += 4;

        if offset + ext_data_len > ext_end {
            return None;
        }

        // SNI extension type = 0
        if ext_type == 0 {
            return parse_sni_extension(&data[offset..offset + ext_data_len]);
        }

        offset += ext_data_len;
    }

    None
}

fn parse_sni_extension(data: &[u8]) -> Option<String> {
    if data.len() < 5 {
        return None;
    }

    // SNI list length
    let list_len = u16::from_be_bytes([data[0], data[1]]) as usize;
    if list_len + 2 > data.len() {
        return None;
    }

    let mut offset = 2;
    while offset + 3 <= 2 + list_len {
        let name_type = data[offset];
        let name_len = u16::from_be_bytes([data[offset + 1], data[offset + 2]]) as usize;
        offset += 3;

        if offset + name_len > data.len() {
            return None;
        }

        // Name type 0 = hostname
        if name_type == 0 {
            return String::from_utf8(data[offset..offset + name_len].to_vec()).ok();
        }

        offset += name_len;
    }

    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_extract_sni_valid() {
        // Real TLS ClientHello with SNI = "example.com"
        let client_hello = include_bytes!("../testdata/client_hello_example.bin");
        assert_eq!(extract_sni(client_hello), Some("example.com".to_string()));
    }

    #[test]
    fn test_extract_sni_no_sni() {
        // ClientHello without SNI extension
        let no_sni = include_bytes!("../testdata/client_hello_no_sni.bin");
        assert_eq!(extract_sni(no_sni), None);
    }

    #[test]
    fn test_extract_sni_invalid() {
        // Not TLS
        assert_eq!(extract_sni(b"GET / HTTP/1.1"), None);
        assert_eq!(extract_sni(&[]), None);
        assert_eq!(extract_sni(&[22, 3, 1, 0, 5, 1, 0, 0, 1, 0]), None);
    }
}
```

**File:** `crates/hush-proxy/src/lib.rs` (update)

```rust
pub mod dns;
pub mod policy;
pub mod sni;

pub use sni::extract_sni;
```

### 5. Test Data for SNI

Create test data files by capturing real TLS handshakes:

**Script:** `crates/hush-proxy/testdata/generate.sh`

```bash
#!/bin/bash
# Generate test TLS ClientHello data

# With SNI
openssl s_client -connect example.com:443 -servername example.com </dev/null 2>/dev/null &
# Capture first packet with tcpdump or similar

# Create minimal test fixtures manually for determinism
```

## Required Workflow

1. **`/superpowers:writing-plans`** - Create detailed plan
2. **`/superpowers:subagent-driven-development`** - Execute with fast iteration
3. **`/superpowers:verification-before-completion`** - Verify all changes work

## Acceptance Criteria

- [ ] Homebrew formula has update mechanism in release workflow
- [ ] `.github/dependabot.yml` configured for Cargo, npm, pip, actions
- [ ] Docker Compose example in `examples/docker-compose/`
- [ ] `docker-compose up` starts working hushd
- [ ] SNI extraction parses real TLS ClientHello
- [ ] SNI tests pass with captured test data
- [ ] All existing tests still pass
