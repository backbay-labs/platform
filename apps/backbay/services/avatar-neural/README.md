# Avatar Neural Service

GPU-backed inference service for streaming a neural avatar frame from incoming webcam frames.

This service is intentionally model-agnostic. The current implementation uses a lightweight
DeepLabV3 MobileNet model to create a neural foreground cutout as a placeholder. Swap the
`NeuralAvatarEngine` with your preferred head-avatar model (LivePortrait, Avatarify, etc.).

## Endpoints

- `GET /health` -> `{ "ok": true }`
- `POST /v1/render`
  - Request JSON:
    ```json
    {
      "sessionId": "<uuid>",
      "frameData": "<base64-jpeg>",
      "timestamp": "2024-01-01T00:00:00.000Z",
      "contentType": "image/jpeg"
    }
    ```
  - Response JSON:
    ```json
    {
      "image": "<base64-jpeg>",
      "width": 512,
      "height": 512,
      "contentType": "image/jpeg",
      "latencyMs": 42
    }
    ```

## Local Run

```bash
cd apps/backbay/services/avatar-neural
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pip install torch --index-url https://download.pytorch.org/whl/cu121
uvicorn app:app --host 0.0.0.0 --port 8888
```

## Docker

```bash
cd apps/backbay/services/avatar-neural
docker build -t avatar-neural:local .
docker run --gpus all -p 8888:8888 avatar-neural:local
```

## RunPod (Pod)

1. Build and push the image to a registry RunPod can access (GHCR/ECR/DockerHub).
2. Create a RunPod pod with HTTP port `8888` exposed.
3. Set the BFF env var to the RunPod proxy URL:

```bash
AVATAR_NEURAL_ENDPOINT=https://<pod-id>-8888.proxy.runpod.net
```

### Deploy helper (optional)

Use the helper script to create a pod once your image is pushed:

```bash
export AVATAR_NEURAL_IMAGE=ghcr.io/your-org/avatar-neural:latest
python scripts/runpod_avatar_deploy.py
```

## Optional Auth

Set `AVATAR_NEURAL_TOKEN` in the container and pass it in the BFF request header
`x-avatar-token` to require a shared secret.
