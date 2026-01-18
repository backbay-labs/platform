#!/bin/bash
# Setup script for FLUX.2-klein pod
# Run this on the RunPod pod: cyntra-flux-klein (2zlc7ke1xipd8n)
# SSH: ssh 2zlc7ke1xipd8n-644113db@ssh.runpod.io -i ~/.ssh/id_ed25519

set -e

echo "=== Setting up FLUX.2-klein on RunPod ==="

# Create output directories
mkdir -p /workspace/outputs
mkdir -p /workspace/models

# Upgrade pip and install dependencies
pip install --upgrade pip
pip install -U diffusers transformers accelerate torch pillow fastapi uvicorn pydantic

# Login to HuggingFace
echo "Logging into HuggingFace..."
if [ -n "$HUGGINGFACE_TOKEN" ]; then
    huggingface-cli login --token "$HUGGINGFACE_TOKEN"
else
    echo "Warning: HUGGINGFACE_TOKEN not set. You may need to login manually."
    echo "Run: huggingface-cli login"
fi

# Download FLUX.2-klein model (this will take a while - ~20GB)
echo "=== Downloading FLUX.2-klein model (this may take 10-20 minutes) ==="
python3 << 'PYEOF'
import torch
from diffusers import Flux2KleinPipeline

print("Loading FLUX.2-klein from HuggingFace...")
pipe = Flux2KleinPipeline.from_pretrained(
    "black-forest-labs/FLUX.2-klein-9B",
    torch_dtype=torch.bfloat16
)
print("Saving to /workspace/models/flux2-klein...")
pipe.save_pretrained("/workspace/models/flux2-klein")
print("Model saved successfully!")
PYEOF

# Create the inference server
echo "=== Creating inference server ==="
cat > /workspace/flux_server.py << 'EOF'
"""
FLUX.2-klein Inference Server for Sigil Generation
"""
import os
import hashlib
from datetime import datetime
from pathlib import Path

import torch
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel
from diffusers import Flux2KleinPipeline

app = FastAPI(title="FLUX.2-klein Sigil Server")

# Load model on startup
print("Loading FLUX.2-klein model...")
pipe = Flux2KleinPipeline.from_pretrained(
    "/workspace/models/flux2-klein",
    torch_dtype=torch.bfloat16
)
pipe.enable_model_cpu_offload()
print("Model loaded successfully!")

OUTPUT_DIR = Path("/workspace/outputs")
OUTPUT_DIR.mkdir(exist_ok=True)

class SigilRequest(BaseModel):
    """Request for sigil generation"""
    prompt: str
    seed: int = 0
    width: int = 1024
    height: int = 1024
    steps: int = 4
    guidance_scale: float = 1.0

class SigilResponse(BaseModel):
    """Response with generated sigil info"""
    path: str
    filename: str
    seed: int
    prompt: str
    generation_time_ms: int

@app.get("/health")
def health():
    """Health check endpoint"""
    return {"status": "healthy", "model": "FLUX.2-klein-9B"}

@app.post("/generate", response_model=SigilResponse)
def generate(req: SigilRequest):
    """Generate a sigil image from prompt"""
    start = datetime.now()

    try:
        generator = torch.Generator("cuda").manual_seed(req.seed)

        image = pipe(
            req.prompt,
            height=req.height,
            width=req.width,
            guidance_scale=req.guidance_scale,
            num_inference_steps=req.steps,
            generator=generator
        ).images[0]

        # Save with deterministic filename
        prompt_hash = hashlib.sha256(req.prompt.encode()).hexdigest()[:8]
        filename = f"sigil_{req.seed}_{prompt_hash}.png"
        path = OUTPUT_DIR / filename
        image.save(path)

        elapsed_ms = int((datetime.now() - start).total_seconds() * 1000)

        return SigilResponse(
            path=str(path),
            filename=filename,
            seed=req.seed,
            prompt=req.prompt,
            generation_time_ms=elapsed_ms
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/outputs/{filename}")
def get_output(filename: str):
    """Download a generated image"""
    path = OUTPUT_DIR / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(path, media_type="image/png")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8888)
EOF

echo "=== Setup complete! ==="
echo ""
echo "To start the server, run:"
echo "  python /workspace/flux_server.py"
echo ""
echo "Or run in background:"
echo "  nohup python /workspace/flux_server.py > /workspace/flux_server.log 2>&1 &"
echo ""
echo "Test with:"
echo "  curl -X POST http://localhost:8888/generate -H 'Content-Type: application/json' -d '{\"prompt\": \"techno-gothic sigil, sacred geometry, gold on black\", \"seed\": 42}'"
