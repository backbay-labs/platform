#!/usr/bin/env python3
"""
Generate Home Realm assets via the DALL-E → Trellis → Meshy pipeline.

Outputs:
  kernel/playtest_output/{name}_concept.png
  kernel/playtest_output/{name}_asset.glb
  kernel/playtest_output/{name}_textured/model.glb (+ PBR maps)
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import subprocess
import sys
import time
from pathlib import Path
from typing import Any
from urllib import error, request

REPO_ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = REPO_ROOT / "kernel" / "playtest_output"
ENV_PATH = REPO_ROOT / ".env"

SSH_HOST = "38.128.233.145"
SSH_PORT = 28369
TRELLIS_PORT = 8080
TRELLIS_SEED = 42

ASSET_STYLE = (
    "mystical fantasy, bioluminescent, blues/purples/cyans, crystal and ancient stone accents"
)
CONCEPT_SUFFIX = (
    "centered composition, isolated on clean background, studio lighting, high detail, "
    "3D game asset style, single object, no environment"
)
TEXTURE_SUFFIX = (
    "stylized fantasy PBR materials, subtle wear, emissive glow accents, game-ready"
)

ASSETS: list[dict[str, str]] = [
    # Structures
    {
        "name": "wizard_tower",
        "concept": "Tall mystical wizard tower spire with glowing windows and crystal cap",
        "texture": "Wizard tower spire, ancient stone, glowing windows, crystal cap",
    },
    {
        "name": "cottage",
        "concept": "Cozy fantasy cottage with thatched roof, rounded wooden door, small chimney",
        "texture": "Fantasy cottage, thatched roof, warm wooden door, subtle moss and vines",
    },
    {
        "name": "shrine",
        "concept": "Small sacred shrine altar, stone pedestal, glowing runes, crystal inlay",
        "texture": "Sacred shrine altar, ancient stone, glowing runes, crystal inlay",
    },
    {
        "name": "bridge",
        "concept": "Ornate stone and crystal bridge segment, arched, carved runes, modular",
        "texture": "Stone and crystal bridge segment, carved runes, modular piece",
    },
    {
        "name": "archway",
        "concept": "Decorative stone archway, carved runes, small crystals, empty portal frame",
        "texture": "Stone archway gateway, carved runes, crystal accents",
    },
    # Terrain
    {
        "name": "ground_tile",
        "concept": "Modular ground tile, grassy mossy surface, small crystals, clean edges",
        "texture": "Ground tile, grass and moss, small crystals, subtle dirt",
    },
    {
        "name": "cliff_edge",
        "concept": "Rocky cliff edge module, layered rock, moss and vines, crystal veins",
        "texture": "Cliff edge, layered rock, mossy patches, crystal veins",
    },
    {
        "name": "stepping_stones",
        "concept": "Set of floating stepping stones, uneven rocks, glowing moss",
        "texture": "Stepping stones, rough rock, glowing moss accents",
    },
    {
        "name": "waterfall_rock",
        "concept": "Rock formation with carved water channels, wet stone, mossy edges",
        "texture": "Waterfall rock, wet stone, carved channels, mossy edges",
    },
    # Vegetation
    {
        "name": "flower_cluster",
        "concept": "Cluster of glowing fantasy flowers, bioluminescent petals and stems",
        "texture": "Fantasy flower cluster, glowing petals, soft gradients",
    },
    {
        "name": "bush_magical",
        "concept": "Magical shrub bush with glowing leaves and faint particle glow",
        "texture": "Magical bush, glowing leaves, subtle sparkles",
    },
    {
        "name": "vine_growth",
        "concept": "Climbing vine growth with glowing tendrils and leaves, modular",
        "texture": "Magical vines, glowing tendrils, leafy growth",
    },
    {
        "name": "lily_pads",
        "concept": "Floating lily pads with glowing edges and small flowers",
        "texture": "Lily pads, soft green surface, glowing edges, small flowers",
    },
    # Interactive
    {
        "name": "treasure_chest",
        "concept": "Ornate magical treasure chest with metal bands and glowing runes",
        "texture": "Treasure chest, carved wood and metal bands, glowing runes",
    },
    {
        "name": "portal_frame",
        "concept": "Active portal frame, stone gateway with swirling energy and crystal pylons",
        "texture": "Portal frame, stone gateway, crystal pylons, emissive runes",
    },
    {
        "name": "cauldron",
        "concept": "Iron cauldron with glowing potion, etched runes, small stand",
        "texture": "Cauldron, dark metal, glowing potion, etched runes",
    },
    {
        "name": "bookshelf",
        "concept": "Ancient wooden bookshelf with tomes and scrolls, magical glow accents",
        "texture": "Bookshelf, aged wood, tomes and scrolls, glowing accents",
    },
    {
        "name": "lantern",
        "concept": "Floating magical lantern, ornate metal frame, glowing core",
        "texture": "Magical lantern, ornate metal frame, glowing core",
    },
    # Decorative
    {
        "name": "fountain",
        "concept": "Magical fountain, stone basin, flowing water, glowing runes",
        "texture": "Stone fountain, water basin, glowing runes, wet stone",
    },
    {
        "name": "statue",
        "concept": "Guardian statue, ancient stone figure with subtle glow accents",
        "texture": "Guardian statue, ancient stone, subtle glow accents",
    },
    {
        "name": "bench",
        "concept": "Mystical stone bench with carved runes and crystal accents",
        "texture": "Stone bench, carved runes, crystal accents",
    },
    {
        "name": "fence_segment",
        "concept": "Decorative fence segment, stone and wood, small glowing crystals",
        "texture": "Fence segment, stone and wood, crystal accents",
    },
    {
        "name": "signpost",
        "concept": "Fantasy signpost, wooden post with hanging signs and runic markings",
        "texture": "Signpost, aged wood, runic markings, small glowing accents",
    },
]


def load_env(env_path: Path) -> None:
    if not env_path.exists():
        return
    for line in env_path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip("'\"")
        if key and value and key not in os.environ:
            os.environ[key] = value


def http_json(
    url: str,
    payload: dict[str, Any],
    headers: dict[str, str],
    timeout: int = 120,
) -> dict[str, Any]:
    data = json.dumps(payload).encode("utf-8")
    req = request.Request(url, data=data, headers=headers)
    with request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def http_get_json(url: str, headers: dict[str, str], timeout: int = 120) -> dict[str, Any]:
    req = request.Request(url, headers=headers)
    with request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def generate_concept(
    name: str,
    prompt: str,
    output_path: Path,
    api_key: str,
    retries: int = 3,
) -> None:
    payload = {
        "model": "dall-e-3",
        "prompt": f"{prompt}, {ASSET_STYLE}, {CONCEPT_SUFFIX}",
        "n": 1,
        "size": "1024x1024",
        "response_format": "b64_json",
    }
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    for attempt in range(1, retries + 1):
        try:
            result = http_json("https://api.openai.com/v1/images/generations", payload, headers)
            image_b64 = result["data"][0]["b64_json"]
            output_path.write_bytes(base64.b64decode(image_b64))
            return
        except error.HTTPError as exc:
            msg = exc.read().decode("utf-8", errors="ignore")
            if attempt == retries:
                raise RuntimeError(f"OpenAI concept failed for {name}: {msg}") from exc
            time.sleep(5 * attempt)
        except Exception as exc:
            if attempt == retries:
                raise RuntimeError(f"OpenAI concept failed for {name}: {exc}") from exc
            time.sleep(5 * attempt)


def run_cmd(cmd: list[str]) -> None:
    subprocess.run(cmd, check=True)


def generate_mesh(
    name: str,
    concept_path: Path,
    output_path: Path,
    host: str,
    port: int,
    trellis_port: int,
    seed: int,
) -> None:
    image_b64 = base64.b64encode(concept_path.read_bytes()).decode("utf-8")
    request_json = {"image_base64": image_b64, "seed": seed}
    tmp_path = Path("/tmp") / f"{name}_request.json"
    tmp_path.write_text(json.dumps(request_json))

    ssh_opts = ["-o", "StrictHostKeyChecking=accept-new"]
    remote_request = f"/workspace/{name}_request.json"
    remote_output = f"/workspace/{name}_output.glb"

    run_cmd(
        [
            "scp",
            *ssh_opts,
            "-P",
            str(port),
            str(tmp_path),
            f"root@{host}:{remote_request}",
        ]
    )
    run_cmd(
        [
            "ssh",
            *ssh_opts,
            "-p",
            str(port),
            f"root@{host}",
            (
                "curl -s -X POST -H 'Content-Type: application/json' "
                f"-d @{remote_request} http://localhost:{trellis_port}/generate "
                f"-o {remote_output}"
            ),
        ]
    )
    run_cmd(
        [
            "scp",
            *ssh_opts,
            "-P",
            str(port),
            f"root@{host}:{remote_output}",
            str(output_path),
        ]
    )


def texture_asset(
    name: str,
    glb_path: Path,
    concept_path: Path,
    output_dir: Path,
    api_key: str,
) -> None:
    glb_data = glb_path.read_bytes()
    img_data = concept_path.read_bytes()

    payload = {
        "model_url": f"data:application/octet-stream;base64,{base64.b64encode(glb_data).decode()}",
        "image_style_url": f"data:image/png;base64,{base64.b64encode(img_data).decode()}",
        "text_style_prompt": f"{name.replace('_', ' ')}, {ASSET_STYLE}, {TEXTURE_SUFFIX}",
        "enable_original_uv": False,
        "enable_pbr": True,
        "ai_model": "meshy-5",
    }
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    submit = http_json("https://api.meshy.ai/openapi/v1/retexture", payload, headers, timeout=300)
    task_id = submit["result"]

    status_url = f"https://api.meshy.ai/openapi/v1/retexture/{task_id}"
    while True:
        status = http_get_json(status_url, {"Authorization": f"Bearer {api_key}"})
        if status.get("status") == "SUCCEEDED":
            break
        if status.get("status") == "FAILED":
            message = status.get("task_error", {}).get("message", "Meshy task failed")
            raise RuntimeError(f"Meshy failed for {name}: {message}")
        time.sleep(15)

    output_dir.mkdir(parents=True, exist_ok=True)
    (output_dir / "meshy_task.json").write_text(json.dumps(status, indent=2))

    model_url = status["model_urls"]["glb"]
    request.urlretrieve(model_url, str(output_dir / "model.glb"))

    textures = status.get("texture_urls", [])
    if textures:
        tex = textures[0]
        for tex_type in ["base_color", "metallic", "normal", "roughness"]:
            url = tex.get(tex_type)
            if url:
                request.urlretrieve(url, str(output_dir / f"{tex_type}.png"))


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate Home Realm assets")
    parser.add_argument("--stage", choices=["concept", "mesh", "texture", "all"], default="all")
    parser.add_argument("--assets", help="Comma-separated asset names to run")
    parser.add_argument("--force", action="store_true", help="Regenerate even if files exist")
    parser.add_argument("--ssh-host", default=SSH_HOST)
    parser.add_argument("--ssh-port", type=int, default=SSH_PORT)
    parser.add_argument("--trellis-port", type=int, default=TRELLIS_PORT)
    parser.add_argument("--seed", type=int, default=TRELLIS_SEED)
    args = parser.parse_args()

    load_env(ENV_PATH)

    selected = ASSETS
    if args.assets:
        allow = {name.strip() for name in args.assets.split(",") if name.strip()}
        selected = [asset for asset in ASSETS if asset["name"] in allow]
        missing = allow - {asset["name"] for asset in selected}
        if missing:
            print(f"Unknown assets: {', '.join(sorted(missing))}")
            return 1

    openai_key = os.environ.get("OPENAI_API_KEY", "")
    meshy_key = os.environ.get("MESHY_API_KEY", "")

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    failures: list[str] = []

    for asset in selected:
        name = asset["name"]
        concept_path = OUTPUT_DIR / f"{name}_concept.png"
        mesh_path = OUTPUT_DIR / f"{name}_asset.glb"
        texture_dir = OUTPUT_DIR / f"{name}_textured"
        texture_model = texture_dir / "model.glb"

        print(f"\n==> {name}")

        if args.stage in ("concept", "all"):
            if concept_path.exists() and not args.force:
                print("  - concept: exists (skip)")
            else:
                if not openai_key:
                    print("Missing OPENAI_API_KEY (set in .env or env)")
                    return 1
                print("  - concept: generating...")
                try:
                    generate_concept(name, asset["concept"], concept_path, openai_key)
                except Exception as exc:
                    print(f"  ! concept error: {exc}")
                    failures.append(f"{name}: concept")

        if args.stage in ("mesh", "all"):
            if mesh_path.exists() and not args.force:
                print("  - mesh: exists (skip)")
            else:
                if not concept_path.exists():
                    print("  - mesh: missing concept, skipping")
                else:
                    print("  - mesh: generating...")
                    try:
                        generate_mesh(
                            name,
                            concept_path,
                            mesh_path,
                            host=args.ssh_host,
                            port=args.ssh_port,
                            trellis_port=args.trellis_port,
                            seed=args.seed,
                        )
                    except Exception as exc:
                        print(f"  ! mesh error: {exc}")
                        failures.append(f"{name}: mesh")

        if args.stage in ("texture", "all"):
            if texture_model.exists() and not args.force:
                print("  - texture: exists (skip)")
            else:
                if not mesh_path.exists() or not concept_path.exists():
                    print("  - texture: missing inputs, skipping")
                else:
                    if not meshy_key:
                        print("Missing MESHY_API_KEY (set in .env or env)")
                        return 1
                    print("  - texture: generating...")
                    try:
                        texture_asset(name, mesh_path, concept_path, texture_dir, meshy_key)
                    except Exception as exc:
                        print(f"  ! texture error: {exc}")
                        failures.append(f"{name}: texture")

    if failures:
        print("\nFailures:")
        for item in failures:
            print(f"  - {item}")
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
