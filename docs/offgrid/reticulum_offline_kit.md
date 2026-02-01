# Reticulum Offline Install Kit (Aegis Spine)

This guide describes how to build and ship an **offline install kit** for the Reticulum plane:

- **Wheelhouse**: pre-downloaded Python wheels for the Reticulum adapter.
- **Pi image**: Raspberry Pi SD-card image with Reticulum + Cyntra preinstalled.
- **Live USB**: bootable image for laptops (field deployments).
- **Local manual (PDF)**: printable operational guide.

Artifacts are staged under `dist/reticulum_offgrid/` (ignored by git).

## 1) Wheelhouse (Python deps)

Generate a local wheel cache with all Reticulum dependencies:

```bash
scripts/reticulum_offgrid/build_wheelhouse.sh
```

Outputs to: `dist/reticulum_offgrid/wheels/`

To install offline on a node:

```bash
python -m pip install --no-index --find-links dist/reticulum_offgrid/wheels "cyntra[reticulum]"
```

## 2) Local Manual (PDF)

Edit the Markdown manual in:

```
docs/offgrid/reticulum_manual.md
```

Then render to PDF:

```bash
scripts/reticulum_offgrid/build_manual_pdf.sh
```

Outputs to: `dist/reticulum_offgrid/manual/reticulum_manual.pdf`

## 3) Raspberry Pi Image

Build a Pi image with Reticulum + Cyntra baked in:

```bash
scripts/reticulum_offgrid/build_pi_image.sh
```

This uses `pi-gen` and the wheelhouse from step 1. Output images go to:

```
dist/reticulum_offgrid/images/
```

## 4) Live USB Image

Build a bootable live USB image for laptops:

```bash
scripts/reticulum_offgrid/build_live_usb.sh
```

Outputs to:

```
dist/reticulum_offgrid/images/
```

## 5) Field Boot Checklist

1. Insert SD card / USB and boot.
2. Import peers via USB or QR:
   ```bash
   cyntra spine reticulum peers import --input /media/usb/peerbook.json
   # or
   cyntra spine reticulum peers import --qr "<payload>"
   ```
3. Start adapter:
   ```bash
   cyntra spine reticulum start --mode reticulum --data-dir .cyntra/spine --peer <peer_hash>
   ```

## Notes

- The Reticulum adapter does not require internet once dependencies are installed.
- Peer discovery is persisted in `reticulum_peerbook.json` and can be exchanged via USB/QR.
