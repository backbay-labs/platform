# RunPod Blender LTS (4.2) Template

This folder contains a GPU-friendly Blender 4.2 LTS image and a minimal runner.
Use it for fast preview renders and world builds (keep determinism gates on CPU).

## Recommended Pod Settings

- GPU: RTX 4090 (best value for Blender)
- vCPU: 8
- RAM: 30 GB
- Volume: 100 GB
- Container Disk: 20 GB
- Mount Path: `/workspace`
- Ports: `22/tcp` only (no public HTTP ports needed)

## Image Target (RunPod Manager)

`kernel/src/cyntra/fab/runpod_manager.py` exposes `image_target="blender_lts"`.
Override with `RUNPOD_IMAGE_BLENDER_LTS` if you push to a private registry.

## RunPod Template JSON (podFindAndDeployOnDemand input)

```json
{
  "cloudType": "ALL",
  "gpuCount": 1,
  "gpuTypeId": "NVIDIA GeForce RTX 4090",
  "minVcpuCount": 8,
  "minMemoryInGb": 30,
  "volumeInGb": 100,
  "containerDiskInGb": 20,
  "volumeMountPath": "/workspace",
  "ports": "22/tcp",
  "name": "fab-blender-lts",
  "imageName": "ghcr.io/glia-fab/fab-blender-runpod:4.2.3",
  "env": [
    {"key": "FAB_USE_XVFB", "value": "1"},
    {"key": "FAB_SEED", "value": "42"},
    {"key": "FAB_UNTIL_STAGE", "value": "export"},
    {"key": "FAB_WORLD_PATH", "value": "/workspace/fab/worlds/jibglr"}
  ]
}
```

## Notes

- Push the image to a registry RunPod can access (e.g., GHCR) and update `imageName`.
- The runner executes `fab-world` when `FAB_WORLD_PATH` is set; otherwise it runs any command.

## Push to GHCR

Use the helper script:

```bash
FAB_REGISTRY_USER=glia-fab
docker login ghcr.io -u "$FAB_REGISTRY_USER"
./fab/runpod/blender/push_ghcr.sh
```

Optional overrides:

- `VERSION=4.2.3`
- `TAG=4.2.3`
- `IMAGE_BASE=ghcr.io/glia-fab/fab-blender-runpod`
- `PLATFORM=linux/amd64`
- `PUSH_LATEST=1`
