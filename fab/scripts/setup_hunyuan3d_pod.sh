#!/bin/bash
# Setup script for Hunyuan3D pod
# Run this on the RunPod pod: cyntra-hunyuan3d-test-migration (day8ltgy7vtvm8)
# SSH: ssh day8ltgy7vtvm8-64410e12@ssh.runpod.io -i ~/.ssh/id_ed25519

set -e

echo "=== Setting up Hunyuan3D on RunPod ==="

# Create directories
mkdir -p /workspace/outputs
mkdir -p /workspace/models
mkdir -p /workspace/inputs

# Check if Hunyuan3D is already cloned
if [ ! -d "/workspace/Hunyuan3D-2" ]; then
    echo "Cloning Hunyuan3D-2 repository..."
    cd /workspace
    git clone https://github.com/Tencent/Hunyuan3D-2.git
fi

cd /workspace/Hunyuan3D-2

# Install dependencies
pip install --upgrade pip
pip install -r requirements.txt
pip install fastapi uvicorn pillow

# Download models (if not already downloaded)
echo "=== Downloading Hunyuan3D-2 models ==="
python3 << 'PYEOF'
import os
os.chdir("/workspace/Hunyuan3D-2")

# The model will be downloaded automatically on first use
# But we can pre-download to save time later
try:
    from hy3dgen.texgen import Hunyuan3DPaintPipeline
    from hy3dgen.shapegen import Hunyuan3DImageTo3DPipeline

    print("Initializing Image-to-3D pipeline (this downloads the model)...")
    shape_pipe = Hunyuan3DImageTo3DPipeline.from_pretrained(
        "tencent/Hunyuan3D-2",
        subfolder="hunyuan3d-dit-v2-0",
        use_safetensors=True
    )
    print("Shape model loaded!")

    print("Initializing texture pipeline...")
    paint_pipe = Hunyuan3DPaintPipeline.from_pretrained(
        "tencent/Hunyuan3D-2",
        subfolder="hunyuan3d-paint-v2-0",
        use_safetensors=True
    )
    print("Paint model loaded!")

except Exception as e:
    print(f"Note: Model loading may need adjustment: {e}")
    print("Models will be downloaded on first use.")
PYEOF

# Create inference server
echo "=== Creating Hunyuan3D inference server ==="
cat > /workspace/hunyuan3d_server.py << 'EOF'
"""
Hunyuan3D-2 Inference Server for Sigil 3D Generation
"""
import os
import sys
from datetime import datetime
from pathlib import Path

os.chdir("/workspace/Hunyuan3D-2")
sys.path.insert(0, "/workspace/Hunyuan3D-2")

from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.responses import FileResponse
from pydantic import BaseModel
from PIL import Image
import torch

app = FastAPI(title="Hunyuan3D-2 Sigil Server")

# Lazy load models
shape_pipe = None
paint_pipe = None

OUTPUT_DIR = Path("/workspace/outputs")
INPUT_DIR = Path("/workspace/inputs")
OUTPUT_DIR.mkdir(exist_ok=True)
INPUT_DIR.mkdir(exist_ok=True)

def load_models():
    global shape_pipe, paint_pipe
    if shape_pipe is None:
        from hy3dgen.shapegen import Hunyuan3DImageTo3DPipeline
        from hy3dgen.texgen import Hunyuan3DPaintPipeline

        print("Loading shape generation model...")
        shape_pipe = Hunyuan3DImageTo3DPipeline.from_pretrained(
            "tencent/Hunyuan3D-2",
            subfolder="hunyuan3d-dit-v2-0",
            use_safetensors=True,
            torch_dtype=torch.float16
        )
        shape_pipe.to("cuda")

        print("Loading texture painting model...")
        paint_pipe = Hunyuan3DPaintPipeline.from_pretrained(
            "tencent/Hunyuan3D-2",
            subfolder="hunyuan3d-paint-v2-0",
            use_safetensors=True,
            torch_dtype=torch.float16
        )
        paint_pipe.to("cuda")

        print("Models loaded!")

class MeshResponse(BaseModel):
    """Response with generated mesh info"""
    mesh_path: str
    textured_mesh_path: str | None
    input_image: str
    generation_time_ms: int

@app.get("/health")
def health():
    """Health check"""
    return {"status": "healthy", "model": "Hunyuan3D-2"}

@app.post("/generate", response_model=MeshResponse)
async def generate(
    image: UploadFile = File(...),
    seed: int = 42,
    texture: bool = True
):
    """Generate 3D mesh from image"""
    load_models()
    start = datetime.now()

    try:
        # Save uploaded image
        input_path = INPUT_DIR / f"input_{seed}.png"
        with open(input_path, "wb") as f:
            content = await image.read()
            f.write(content)

        # Load image
        img = Image.open(input_path).convert("RGB")

        # Generate mesh
        generator = torch.Generator("cuda").manual_seed(seed)
        mesh = shape_pipe(
            img,
            num_inference_steps=50,
            generator=generator
        )

        # Save mesh
        mesh_filename = f"sigil_{seed}.glb"
        mesh_path = OUTPUT_DIR / mesh_filename
        mesh.export(str(mesh_path))

        textured_path = None
        if texture:
            # Generate textures
            textured_mesh = paint_pipe(
                mesh,
                img,
                num_inference_steps=20,
                generator=generator
            )
            textured_filename = f"sigil_{seed}_textured.glb"
            textured_path = OUTPUT_DIR / textured_filename
            textured_mesh.export(str(textured_path))

        elapsed_ms = int((datetime.now() - start).total_seconds() * 1000)

        return MeshResponse(
            mesh_path=str(mesh_path),
            textured_mesh_path=str(textured_path) if textured_path else None,
            input_image=str(input_path),
            generation_time_ms=elapsed_ms
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/outputs/{filename}")
def get_output(filename: str):
    """Download a generated mesh"""
    path = OUTPUT_DIR / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    return FileResponse(path, media_type="model/gltf-binary")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8080)
EOF

echo "=== Setup complete! ==="
echo ""
echo "To start the server, run:"
echo "  python /workspace/hunyuan3d_server.py"
echo ""
echo "Or run in background:"
echo "  nohup python /workspace/hunyuan3d_server.py > /workspace/hunyuan3d_server.log 2>&1 &"
echo ""
echo "Test with:"
echo "  curl -X POST http://localhost:8080/generate -F 'image=@/path/to/sigil.png' -F 'seed=42'"
