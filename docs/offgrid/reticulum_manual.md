# Aegis Spine — Reticulum Field Manual (Offline)

## Purpose

This manual helps operators bring an Aegis Spine node online over Reticulum **without internet access**.

## Quick Start (Operator)

1. Boot from the provided Pi image or live USB.
2. Import peers (USB or QR):
   ```bash
   cyntra spine reticulum peers import --input /media/usb/peerbook.json
   # or
   cyntra spine reticulum peers import --qr "<payload>"
   ```
3. Start the Reticulum adapter:
   ```bash
   cyntra spine reticulum start --mode reticulum --data-dir .cyntra/spine
   ```

## Peer Exchange

Export your peerbook for other operators:

```bash
cyntra spine reticulum peers export --output peerbook.json
# or (QR payload)
cyntra spine reticulum peers export --format qr
```

## Data Locations

- Reticulum data dir: `.cyntra/spine/`
- Peerbook: `.cyntra/spine/reticulum_peerbook.json`
- Audit log: `.cyntra/spine/spine_reticulum_audit.jsonl`

## Troubleshooting

- **Adapter won’t start**: verify Reticulum (RNS) is installed and `reticulum` mode is enabled.
- **No peers**: import a peerbook or add peers manually.
- **Slow sync**: Reticulum is low-bandwidth by design; use small facts + pointers.

## Safety Notes

Revocations can bypass normal rate limits, but are still capped by size and a dedicated rate bucket.
