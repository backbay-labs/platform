# Cluster Hero Videos

This project generates **30s** looping hero videos (and posters) for the cluster landing UI.

## Outputs (web UI)

Published assets go to:
- `apps/backbay/client/web/public/videos/clusters/<cluster>.mp4`
- `apps/backbay/client/web/public/videos/clusters/<cluster>-poster.jpg`

Cluster IDs currently used by the UI:
`alexandria`, `alpha`, `baia`, `opus`, `kdot`, `aegis`.

## Worlds

Each cluster has its own world:
- `fab/projects/cluster_videos/<cluster>/world.yaml`

Shared stages live in:
- `fab/projects/cluster_videos/shared/stages/`

## Run a single cluster

Example (full publish):
```bash
PYTHONPATH=kernel/src \
  python -m cyntra.fab.world build \
  --world fab/projects/cluster_videos/kdot \
  --output .cyntra/runs/cluster_videos/dev_kdot \
  --until publish \
  --param enhance.mode=polish
```

Fast smoke test (low res + short duration; does not publish):
```bash
PYTHONPATH=kernel/src \
  python -m cyntra.fab.world build \
  --world fab/projects/cluster_videos/kdot \
  --output /tmp/cluster_kdot_smoke \
  --until enhance \
  --param hero.duration_seconds=1 \
  --param hero.resolution='[320,180]' \
  --param hero.depth_resolution='[320,180]' \
  --param hero.samples=4 \
  --param enhance.mode=polish
```

## Build all clusters (batch)

Use the batch runner:
```bash
python fab/scripts/build_cluster_videos.py --enhance-mode polish
```

Useful flags:
- `--clusters kdot opus` to target a subset
- `--skip-existing` to avoid rebuilding already-published mp4s
- `--no-publish` to disable publish side effects (still writes run outputs)

## Enhancement modes

Configured via `enhance.mode`:
- `none`: publish the Blender/Cycles render as-is
- `polish`: subtle deterministic `ffmpeg` polish pass
- `depth`: depth-guided re-render via ComfyUI (higher stylization / variance)

### Depth mode (ComfyUI)

Requires a running ComfyUI server and the workflow:
- `fab/pipeline/workflows/comfyui/video/ltx2_depth_control.json`

Notes:
- LTX2 "length" is in **latent frames**, not output frames. For this workflow, output frames are `length * 9`.
- The `enhance` stage automatically picks the smallest valid `length` (must be `8k+1`) and then trims the result to the exact target duration.
- Override the mapping with `--param enhance.ltx_frames_per_length=9` if you ever swap models/workflows.
- Use `--param enhance.keep_intermediates=true` to keep `stages/enhance/intermediates/` (depth guide + raw ComfyUI output).

Env vars:
```bash
export COMFYUI_BASE_URL='https://<pod>-8888.proxy.runpod.net'  # optional (preferred for RunPod)
export COMFYUI_HOST=localhost
export COMFYUI_PORT=8188
export COMFYUI_TIMEOUT_SECONDS=1800
```

Tip: if you need HuggingFace auth for model downloads on a pod, set `HUGGINGFACE_HUB_TOKEN` via RunPod Secrets (or `huggingface-cli login` inside the pod) rather than copying your local `.env`.

## Publishing safety

The `publish` stage refuses to write outside:
`apps/backbay/client/web/public/`

Override publish destination (still must be under the public dir):
```bash
--param publish.public_subdir='apps/backbay/client/web/public/videos/clusters'
```
