---
name: hushclaw-ws23-service-files
description: Create systemd and launchd service files for production deployment
---

# WS23: Service Files

Create systemd and launchd service files for production deployment.

## Priority: P2 (Nice-to-Have)

## Working Directory
`/Users/connor/Medica/hushclaw`

## Branch
`hushclaw/ws23-service-files`

## Context

For production deployments, users need:
- Linux: systemd service file
- macOS: launchd plist
- Documentation for both

## Deliverables

### 1. Directory Structure

```
deploy/
├── systemd/
│   ├── hushd.service
│   ├── hushd@.service      # Template for multiple instances
│   └── README.md
├── launchd/
│   ├── dev.hushclaw.hushd.plist
│   └── README.md
└── README.md               # Overview
```

### 2. systemd Service File

```ini
# deploy/systemd/hushd.service
[Unit]
Description=Hushclaw Security Daemon
Documentation=https://hushclaw.dev/docs
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=hushd
Group=hushd
ExecStart=/usr/local/bin/hushd --config /etc/hushd/config.yaml
ExecReload=/bin/kill -HUP $MAINPID
Restart=on-failure
RestartSec=5

# Security hardening
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
RestrictNamespaces=yes
RestrictRealtime=yes
RestrictSUIDSGID=yes
MemoryDenyWriteExecute=yes
LockPersonality=yes

# Directories
StateDirectory=hushd
LogsDirectory=hushd
ConfigurationDirectory=hushd
RuntimeDirectory=hushd

# Logging
StandardOutput=journal
StandardError=journal
SyslogIdentifier=hushd

# Resource limits
LimitNOFILE=65536
LimitNPROC=4096

[Install]
WantedBy=multi-user.target
```

### 3. systemd Template Service

```ini
# deploy/systemd/hushd@.service
# For running multiple instances: systemctl start hushd@prod hushd@staging

[Unit]
Description=Hushclaw Security Daemon (%i)
Documentation=https://hushclaw.dev/docs
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=hushd
Group=hushd
ExecStart=/usr/local/bin/hushd --config /etc/hushd/%i.yaml
ExecReload=/bin/kill -HUP $MAINPID
Restart=on-failure
RestartSec=5

# Security hardening (same as above)
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes

# Instance-specific directories
StateDirectory=hushd/%i
LogsDirectory=hushd/%i
RuntimeDirectory=hushd/%i

StandardOutput=journal
StandardError=journal
SyslogIdentifier=hushd-%i

[Install]
WantedBy=multi-user.target
```

### 4. systemd README

```markdown
# systemd Service Files

## Installation

```bash
# Copy service file
sudo cp hushd.service /etc/systemd/system/

# Create hushd user
sudo useradd -r -s /sbin/nologin hushd

# Create config directory
sudo mkdir -p /etc/hushd
sudo cp /path/to/config.yaml /etc/hushd/

# Set permissions
sudo chown -R hushd:hushd /etc/hushd

# Reload systemd
sudo systemctl daemon-reload

# Enable and start
sudo systemctl enable hushd
sudo systemctl start hushd
```

## Commands

```bash
# Status
sudo systemctl status hushd

# Logs
sudo journalctl -u hushd -f

# Reload config
sudo systemctl reload hushd

# Restart
sudo systemctl restart hushd
```

## Multiple Instances

Use the template service for multiple instances:

```bash
# Copy template
sudo cp hushd@.service /etc/systemd/system/

# Create instance configs
sudo cp config-prod.yaml /etc/hushd/prod.yaml
sudo cp config-staging.yaml /etc/hushd/staging.yaml

# Start instances
sudo systemctl start hushd@prod
sudo systemctl start hushd@staging
```

## Security Notes

The service file includes extensive hardening:
- Runs as dedicated `hushd` user
- Filesystem restrictions (ProtectSystem, ProtectHome)
- No privilege escalation (NoNewPrivileges)
- Address family restrictions
- Memory protections
```

### 5. launchd Plist

```xml
<!-- deploy/launchd/dev.hushclaw.hushd.plist -->
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>dev.hushclaw.hushd</string>

    <key>ProgramArguments</key>
    <array>
        <string>/usr/local/bin/hushd</string>
        <string>--config</string>
        <string>/usr/local/etc/hushd/config.yaml</string>
    </array>

    <key>RunAtLoad</key>
    <true/>

    <key>KeepAlive</key>
    <dict>
        <key>SuccessfulExit</key>
        <false/>
    </dict>

    <key>WorkingDirectory</key>
    <string>/usr/local/var/hushd</string>

    <key>StandardOutPath</key>
    <string>/usr/local/var/log/hushd/hushd.log</string>

    <key>StandardErrorPath</key>
    <string>/usr/local/var/log/hushd/hushd.err</string>

    <key>EnvironmentVariables</key>
    <dict>
        <key>RUST_LOG</key>
        <string>info</string>
    </dict>

    <key>SoftResourceLimits</key>
    <dict>
        <key>NumberOfFiles</key>
        <integer>65536</integer>
    </dict>

    <key>HardResourceLimits</key>
    <dict>
        <key>NumberOfFiles</key>
        <integer>65536</integer>
    </dict>

    <key>ProcessType</key>
    <string>Background</string>

    <key>ThrottleInterval</key>
    <integer>5</integer>
</dict>
</plist>
```

### 6. launchd README

```markdown
# launchd Service (macOS)

## Installation

```bash
# Create directories
sudo mkdir -p /usr/local/etc/hushd
sudo mkdir -p /usr/local/var/hushd
sudo mkdir -p /usr/local/var/log/hushd

# Copy config
sudo cp /path/to/config.yaml /usr/local/etc/hushd/

# Copy plist
sudo cp dev.hushclaw.hushd.plist /Library/LaunchDaemons/

# Set permissions
sudo chown root:wheel /Library/LaunchDaemons/dev.hushclaw.hushd.plist
sudo chmod 644 /Library/LaunchDaemons/dev.hushclaw.hushd.plist

# Load and start
sudo launchctl load /Library/LaunchDaemons/dev.hushclaw.hushd.plist
```

## Commands

```bash
# Status
sudo launchctl list | grep hushd

# Stop
sudo launchctl unload /Library/LaunchDaemons/dev.hushclaw.hushd.plist

# Start
sudo launchctl load /Library/LaunchDaemons/dev.hushclaw.hushd.plist

# Logs
tail -f /usr/local/var/log/hushd/hushd.log
```

## User-Level Service

For non-root operation, use `~/Library/LaunchAgents/` instead:

```bash
cp dev.hushclaw.hushd.plist ~/Library/LaunchAgents/
launchctl load ~/Library/LaunchAgents/dev.hushclaw.hushd.plist
```

Adjust paths in the plist to user-writable locations.
```

### 7. Main Deploy README

```markdown
# Deployment Files

This directory contains service files for production deployment.

## Available Options

| Platform | Directory | Service Manager |
|----------|-----------|-----------------|
| Linux | `systemd/` | systemd |
| macOS | `launchd/` | launchd |
| Docker | `../examples/docker-compose/` | Docker Compose |

## Quick Start

### Linux (systemd)

```bash
sudo cp systemd/hushd.service /etc/systemd/system/
sudo systemctl enable --now hushd
```

### macOS (launchd)

```bash
sudo cp launchd/dev.hushclaw.hushd.plist /Library/LaunchDaemons/
sudo launchctl load /Library/LaunchDaemons/dev.hushclaw.hushd.plist
```

### Docker

```bash
cd examples/docker-compose
docker-compose up -d
```

## Configuration

All deployment methods expect a config file. See `examples/docker-compose/config.yaml` for reference.

## Logs

| Platform | Command |
|----------|---------|
| systemd | `journalctl -u hushd -f` |
| launchd | `tail -f /usr/local/var/log/hushd/hushd.log` |
| Docker | `docker-compose logs -f` |
```

### 8. Homebrew Formula Update

Update `HomebrewFormula/hush.rb` to install service files:

```ruby
def caveats
  <<~EOS
    To start hushd as a service:
      brew services start hushclaw/tap/hush

    Or manually:
      hushd --config /usr/local/etc/hushd/config.yaml

    Service files are available at:
      #{share}/hushd/systemd/  (Linux)
      #{share}/hushd/launchd/  (macOS)
  EOS
end

def install
  # ... existing install steps ...

  # Install service files
  (share/"hushd/systemd").install Dir["deploy/systemd/*"]
  (share/"hushd/launchd").install Dir["deploy/launchd/*"]
end
```

## Required Workflow

Follow these superpowers skills in order:

1. **`/superpowers:writing-plans`** - Create detailed implementation plan
2. **`/superpowers:subagent-driven-development`** - Execute with fast iteration + review stages
3. **`/superpowers:verification-before-completion`** - Verify service files have correct syntax

## Acceptance Criteria

- [ ] `deploy/systemd/hushd.service` created with security hardening
- [ ] `deploy/systemd/hushd@.service` template created
- [ ] `deploy/systemd/README.md` with installation instructions
- [ ] `deploy/launchd/dev.hushclaw.hushd.plist` created
- [ ] `deploy/launchd/README.md` with installation instructions
- [ ] `deploy/README.md` overview created
- [ ] Homebrew formula updated to install service files
- [ ] Documentation links added to main README

## Estimated Effort
2-3 hours

## Dependencies
None - can run immediately

## Source References

- `HomebrewFormula/hush.rb` (existing Homebrew formula)
- `examples/docker-compose/` (existing Docker example)
- systemd.service(5) man page for service file syntax
- launchd.plist(5) man page for plist syntax
