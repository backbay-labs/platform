# Reticulum Off-Grid Kit: Current Status

## End Goal
Ship a fully offline Reticulum kit that can be handed to a non-technical user and still work when the internet is gone:
- A complete wheelhouse (no network needed) for `cyntra[reticulum]`.
- A PDF + markdown manual stored locally on the device.
- A ready-to-boot Raspberry Pi image.
- A bootable live USB ISO.
- A first-boot experience that brings up the Reticulum adapter and includes peerbook import/export.

## What We Did

### Code and CLI
- Added revocation size limits and tests to prevent unbounded bypass.
- Added `reticulum peers export/import` CLI and a simple wizard.

### Offline packaging scripts
- `scripts/reticulum_offgrid/build_wheelhouse.sh`
  - Added cross-platform download flags (`TARGET_PLATFORM`, `PYTHON_VERSION`, `PYTHON_ABI`) so we can build Linux wheelhouses on macOS.
  - Added `pip wheel` to include the local `cyntra` wheel in the wheelhouse.
- `scripts/reticulum_offgrid/build_pi_image.sh`
  - Now copies overlay files into the rootfs with `rsync`.
  - Adds a `00-run-chroot.sh` that installs `cyntra` into `/opt/cyntra/venv` from the offline wheelhouse.
  - Enables the systemd service via symlink.
  - Keeps `RELEASE="trixie"` to match the pi-gen branch.
- Live USB
  - Added a Debian live-build config under `scripts/reticulum_offgrid/live_usb/`.
  - Hook installs a venv and installs `cyntra` offline.
  - Includes `cyntra-reticulum-start` and `cyntra-reticulum.service`.
  - `scripts/reticulum_offgrid/build_live_usb.sh` now builds an ISO via `lb`.

### Manual
- Manual PDF built at `dist/reticulum_offgrid/manual/reticulum_manual.pdf`.

## Where We Are

### Wheelhouse
We produced Linux/aarch64 wheelhouses that include a `cyntra` wheel:
- `dist/reticulum_offgrid/wheels/linux_aarch64_cp311`
- `dist/reticulum_offgrid/wheels/linux_aarch64_cp313` (includes `cyntra-0.1.0-py3-none-any.whl`)

### Pi Image
We are using `/tmp/pi-gen-arm64` (arm64 branch) and building a trixie-based image.
- The build was re-run with:
  - `PI_GEN_ROOT=/tmp/pi-gen-arm64`
  - `WHEELHOUSE=dist/reticulum_offgrid/wheels/linux_aarch64_cp313`
- The build is long-running and Docker started timing out while it was running.
- We need to verify whether the build finished and if an `.img` was produced in:
  - `dist/reticulum_offgrid/images`

### Live USB
Live-build config exists, but the ISO build has not been executed yet because the pi-gen Docker build was still running.

## What To Do Next

### 1) Confirm Pi Image Success
Check for an output image:
```
ls dist/reticulum_offgrid/images
```
If it failed, inspect logs:
```
docker logs pigen_work | tail -n 200
```
If `pigen_work` is stuck or Docker is unresponsive, kill and rerun:
```
docker rm -f pigen_work
export PI_GEN_ROOT=/tmp/pi-gen-arm64
export WHEELHOUSE=dist/reticulum_offgrid/wheels/linux_aarch64_cp313
bash scripts/reticulum_offgrid/build_pi_image.sh
```

### 2) Build an amd64 Wheelhouse for Live USB
```
TARGET_PLATFORM=manylinux2014_x86_64 \
PYTHON_VERSION=3.11 \
PYTHON_ABI=cp311 \
bash scripts/reticulum_offgrid/build_wheelhouse.sh \
dist/reticulum_offgrid/wheels/linux_amd64_cp311
```

### 3) Build Live USB ISO
```
WHEELHOUSE=dist/reticulum_offgrid/wheels/linux_amd64_cp311 \
LIVE_ARCH=amd64 \
bash scripts/reticulum_offgrid/build_live_usb.sh
```
Expected output: ISO(s) in `dist/reticulum_offgrid/images`.

### 4) Sanity Check on Target Hardware
For Pi image / live USB:
- Ensure `/opt/cyntra/venv/bin/cyntra` exists.
- Validate service status:
  - `systemctl status cyntra-reticulum`
- Confirm manual is present in `/opt/cyntra/offgrid/manual/`.

## End-State Verification Checklist
- Offline install: `pip install` never required on target device.
- `cyntra` installs from wheelhouse without network.
- Service auto-starts on boot and brings up Reticulum.
- Peerbook export/import works via CLI.
- PDF/markdown manual available locally.
- Pi image and live USB boot successfully.
