"""
FLUX.1-schnell Inference Server for Art Generation
"""
import base64
import hashlib
import io
import os
from datetime import datetime
from pathlib import Path

import torch
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

app = FastAPI(title="FLUX.1-schnell Server")

# Global pipeline - loaded on first request
_pipeline = None

def get_pipeline():
    global _pipeline
    if _pipeline is None:
        from diffusers import FluxPipeline
        print("Loading FLUX.1-schnell pipeline...")
        _pipeline = FluxPipeline.from_pretrained(
            "black-forest-labs/FLUX.1-schnell",
            torch_dtype=torch.bfloat16
        )
        _pipeline.to("cuda")
        print("Pipeline loaded!")
    return _pipeline

OUTPUT_DIR = Path("/workspace/outputs")
OUTPUT_DIR.mkdir(exist_ok=True)

class GenerateRequest(BaseModel):
    """Request for image generation"""
    prompt: str
    seed: int = 0
    width: int = 1024
    height: int = 1024
    num_inference_steps: int = 4
    guidance_scale: float = 0.0  # FLUX.1-schnell works best with 0.0

class GenerateResponse(BaseModel):
    """Response with generated image info"""
    success: bool
    filename: str
    seed: int
    prompt: str
    generation_time_ms: int
    image_b64: str | None = None

@app.get("/health")
def health():
    """Health check endpoint"""
    return {"status": "ok", "model": "FLUX.1-schnell"}

@app.post("/generate", response_model=GenerateResponse)
def generate(req: GenerateRequest):
    """Generate an image from prompt"""
    start = datetime.now()

    try:
        pipeline = get_pipeline()
        generator = torch.Generator("cuda").manual_seed(req.seed)

        image = pipeline(
            req.prompt,
            height=req.height,
            width=req.width,
            guidance_scale=req.guidance_scale,
            num_inference_steps=req.num_inference_steps,
            max_sequence_length=256,
            generator=generator
        ).images[0]

        # Save with deterministic filename
        prompt_hash = hashlib.sha256(req.prompt.encode()).hexdigest()[:8]
        filename = f"flux_{req.seed}_{prompt_hash}.png"
        path = OUTPUT_DIR / filename
        image.save(path)

        # Encode to base64
        buffer = io.BytesIO()
        image.save(buffer, format="PNG")
        image_b64 = base64.b64encode(buffer.getvalue()).decode()

        elapsed_ms = int((datetime.now() - start).total_seconds() * 1000)

        return GenerateResponse(
            success=True,
            filename=filename,
            seed=req.seed,
            prompt=req.prompt,
            generation_time_ms=elapsed_ms,
            image_b64=image_b64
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

@app.get("/list")
def list_outputs():
    """List all generated images"""
    files = sorted(OUTPUT_DIR.glob("*.png"), key=lambda p: p.stat().st_mtime, reverse=True)
    return {
        "files": [f.name for f in files[:100]],
        "total": len(files)
    }

if __name__ == "__main__":
    import uvicorn
    # Pre-load the model
    get_pipeline()
    uvicorn.run(app, host="0.0.0.0", port=8888)
