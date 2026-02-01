#!/usr/bin/env node
import crypto from "node:crypto";
import { copyFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const shouldFix = args.has("--fix");

const GLB_PATHS = [
  "fab/library/assets/exports/glyph.glb",
  "packages/bb-ui/public/models/glyph.glb",
  "apps/backbay/client/web/public/models/glyph.glb",
];

const REQUIRED_NODE_NAMES = [
  "ol_glyph_root",
  "ol_glyph_core",
  "ol_glyph_ring_01",
  "ol_glyph_ring_02",
  "ol_glyph_ring_03",
  "ol_glyph_ring_04",
  "ol_glyph_eye_l",
  "ol_glyph_eye_r",
  "ol_glyph_brow",
];

const LOOP_STATES = ["Idle", "Listening", "Thinking", "Sleep"];

const REQUIRED_ANIMATION_PREFIXES = [
  // Loops
  "Glyph_Idle_Root",
  "Glyph_Idle_Core",
  "Glyph_Idle_Ring_01",
  "Glyph_Idle_Ring_02",
  "Glyph_Idle_Ring_03",
  "Glyph_Idle_Ring_04",
  "Glyph_Listening_Root",
  "Glyph_Listening_Core",
  "Glyph_Listening_Ring_01",
  "Glyph_Listening_Ring_02",
  "Glyph_Listening_Ring_03",
  "Glyph_Listening_Ring_04",
  "Glyph_Thinking_Root",
  "Glyph_Thinking_Core",
  "Glyph_Thinking_Ring_01",
  "Glyph_Thinking_Ring_02",
  "Glyph_Thinking_Ring_03",
  "Glyph_Thinking_Ring_04",
  "Glyph_Sleep_Root",
  "Glyph_Sleep_Core",
  "Glyph_Sleep_Ring_01",
  "Glyph_Sleep_Ring_02",
  "Glyph_Sleep_Ring_03",
  "Glyph_Sleep_Ring_04",
  "Glyph_Sleep_ol_glyph_eye_l",
  "Glyph_Sleep_ol_glyph_eye_r",
  // One-shots
  "Glyph_Responding_Root",
  "Glyph_Responding_Core",
  "Glyph_Responding_Ring_01",
  "Glyph_Responding_Ring_02",
  "Glyph_Responding_Ring_03",
  "Glyph_Responding_Ring_04",
  "Glyph_Success_Root",
  "Glyph_Success_Core",
  "Glyph_Success_Ring_01",
  "Glyph_Success_Ring_02",
  "Glyph_Success_Ring_03",
  "Glyph_Success_Ring_04",
  "Glyph_Error_Root",
  "Glyph_Error_Core",
  "Glyph_Error_Ring_01",
  "Glyph_Error_Ring_02",
  "Glyph_Error_Ring_03",
  "Glyph_Error_Ring_04",
  "Glyph_Error_Brow",
];

function fail(message) {
  console.error(`✗ ${message}`);
  process.exitCode = 1;
}

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function mustRead(relPath) {
  const absPath = path.join(repoRoot, relPath);
  if (!existsSync(absPath)) {
    fail(`Missing file: ${relPath}`);
    return null;
  }
  return readFileSync(absPath);
}

function parseGlb(glbBuffer) {
  if (glbBuffer.byteLength < 12) {
    throw new Error("GLB too small to contain header");
  }

  const magic = glbBuffer.toString("ascii", 0, 4);
  if (magic !== "glTF") {
    throw new Error(`Invalid GLB magic: ${magic}`);
  }

  const version = glbBuffer.readUInt32LE(4);
  if (version !== 2) {
    throw new Error(`Unsupported glTF version: ${version}`);
  }

  const declaredLength = glbBuffer.readUInt32LE(8);
  if (declaredLength !== glbBuffer.byteLength) {
    // Non-fatal but suspicious.
    console.warn(
      `⚠ GLB length mismatch: header=${declaredLength} actual=${glbBuffer.byteLength}`
    );
  }

  let jsonChunk = null;
  let binChunk = null;
  let offset = 12;

  while (offset + 8 <= glbBuffer.byteLength) {
    const chunkLength = glbBuffer.readUInt32LE(offset);
    const chunkType = glbBuffer.toString("ascii", offset + 4, offset + 8);
    offset += 8;

    if (offset + chunkLength > glbBuffer.byteLength) {
      throw new Error("GLB chunk exceeds file length");
    }

    const chunkData = glbBuffer.subarray(offset, offset + chunkLength);
    offset += chunkLength;

    if (chunkType === "JSON") jsonChunk = chunkData;
    else if (chunkType === "BIN\u0000") binChunk = chunkData;
  }

  if (!jsonChunk) throw new Error("Missing JSON chunk in GLB");

  const json = JSON.parse(jsonChunk.toString("utf8"));
  const bin = binChunk ?? Buffer.alloc(0);

  return { json, bin };
}

const COMPONENT_BYTES = {
  5120: 1, // BYTE
  5121: 1, // UNSIGNED_BYTE
  5122: 2, // SHORT
  5123: 2, // UNSIGNED_SHORT
  5125: 4, // UNSIGNED_INT
  5126: 4, // FLOAT
};

const TYPE_COMPONENTS = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT2: 4,
  MAT3: 9,
  MAT4: 16,
};

function readComponent(buffer, offset, componentType, normalized) {
  let value;
  switch (componentType) {
    case 5120:
      value = buffer.readInt8(offset);
      if (normalized) value = Math.max(-1, value / 127);
      return value;
    case 5121:
      value = buffer.readUInt8(offset);
      if (normalized) value = value / 255;
      return value;
    case 5122:
      value = buffer.readInt16LE(offset);
      if (normalized) value = Math.max(-1, value / 32767);
      return value;
    case 5123:
      value = buffer.readUInt16LE(offset);
      if (normalized) value = value / 65535;
      return value;
    case 5125:
      value = buffer.readUInt32LE(offset);
      if (normalized) value = value / 4294967295;
      return value;
    case 5126:
      return buffer.readFloatLE(offset);
    default:
      throw new Error(`Unsupported accessor componentType: ${componentType}`);
  }
}

function getAccessorView(json, accessorIndex) {
  const accessor = json.accessors?.[accessorIndex];
  if (!accessor) throw new Error(`Missing accessor ${accessorIndex}`);
  if (accessor.sparse) throw new Error("Sparse accessors not supported");

  const bufferView = json.bufferViews?.[accessor.bufferView];
  if (!bufferView) throw new Error(`Missing bufferView ${accessor.bufferView}`);

  const bufferIndex = bufferView.buffer ?? 0;
  if (bufferIndex !== 0) {
    throw new Error(`Unsupported buffer index ${bufferIndex} (expected 0)`);
  }

  const componentBytes = COMPONENT_BYTES[accessor.componentType];
  if (!componentBytes) {
    throw new Error(`Unknown componentType: ${accessor.componentType}`);
  }

  const components = TYPE_COMPONENTS[accessor.type];
  if (!components) throw new Error(`Unknown accessor type: ${accessor.type}`);

  const elementBytes = componentBytes * components;
  const stride = bufferView.byteStride ?? elementBytes;
  const baseOffset =
    (bufferView.byteOffset ?? 0) + (accessor.byteOffset ?? 0);

  return {
    accessor,
    components,
    componentType: accessor.componentType,
    componentBytes,
    stride,
    baseOffset,
    normalized: Boolean(accessor.normalized),
  };
}

function readAccessorElement(bin, view, elementIndex) {
  const { components, componentType, componentBytes, stride, baseOffset, normalized } =
    view;
  const start = baseOffset + elementIndex * stride;
  const out = new Array(components);
  for (let i = 0; i < components; i++) {
    out[i] = readComponent(bin, start + i * componentBytes, componentType, normalized);
  }
  return out;
}

function maxAbsDiff(a, b) {
  let m = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    m = Math.max(m, Math.abs(a[i] - b[i]));
  }
  return m;
}

function valuesMatch(first, last, isQuaternion, eps) {
  if (first.length !== last.length) return false;
  if (!isQuaternion) return maxAbsDiff(first, last) <= eps;
  const direct = maxAbsDiff(first, last);
  const neg = maxAbsDiff(first, last.map((v) => -v));
  return Math.min(direct, neg) <= eps;
}

function validateLoopSeams(glbJson, glbBin) {
  const animations = glbJson.animations ?? [];
  const eps = 1e-4;

  for (const state of LOOP_STATES) {
    const prefix = `Glyph_${state}_`;
    const stateAnims = animations.filter(
      (anim) => typeof anim.name === "string" && anim.name.startsWith(prefix)
    );

    if (stateAnims.length === 0) {
      fail(`Missing loop animations for state: ${state}`);
      continue;
    }

    for (const anim of stateAnims) {
      const samplers = anim.samplers ?? [];
      for (const sampler of samplers) {
        const outputIndex = sampler.output;
        const view = getAccessorView(glbJson, outputIndex);
        const count = view.accessor.count ?? 0;
        if (count === 0) continue;

        const first = readAccessorElement(glbBin, view, 0);
        const last = readAccessorElement(glbBin, view, count - 1);
        const isQuaternion = view.accessor.type === "VEC4";

        if (!valuesMatch(first, last, isQuaternion, eps)) {
          fail(
            `Loop seam in ${anim.name} (accessor ${outputIndex}, type ${view.accessor.type}): ` +
              `first=${JSON.stringify(first)} last=${JSON.stringify(last)}`
          );
        }
      }
    }
  }
}

function main() {
  const buffers = [];
  const hashes = [];

  for (const rel of GLB_PATHS) {
    const buf = mustRead(rel);
    if (!buf) continue;
    buffers.push({ rel, buf });
    hashes.push({ rel, hash: sha256(buf), bytes: buf.byteLength });
  }

  if (process.exitCode) return;

  const [canonical] = buffers;
  if (!canonical) {
    fail("No glyph GLB files found");
    return;
  }

  const canonicalHash = hashes[0].hash;
  const mismatches = hashes.filter((h) => h.hash !== canonicalHash);

  if (mismatches.length > 0) {
    for (const { rel, hash, bytes } of hashes) {
      console.error(`- ${rel}: ${hash.slice(0, 12)}… (${bytes} bytes)`);
    }

    if (shouldFix) {
      for (const { rel } of mismatches) {
        copyFileSync(
          path.join(repoRoot, canonical.rel),
          path.join(repoRoot, rel)
        );
        console.log(`✓ Fixed: ${rel} <- ${canonical.rel}`);
      }
    } else {
      fail(
        "Glyph GLB files are out of sync. Re-export and copy to all runtime locations (or rerun with --fix)."
      );
    }
  }

  if (process.exitCode) return;

  const { json, bin } = parseGlb(canonical.buf);

  const nodeNames = new Set(
    (json.nodes ?? [])
      .map((n) => (typeof n?.name === "string" ? n.name : null))
      .filter(Boolean)
  );

  for (const name of REQUIRED_NODE_NAMES) {
    if (!nodeNames.has(name)) {
      fail(`Missing required node name in GLB: ${name}`);
    }
  }

  const animationNames = (json.animations ?? [])
    .map((a) => (typeof a?.name === "string" ? a.name : ""))
    .filter(Boolean);

  for (const prefix of REQUIRED_ANIMATION_PREFIXES) {
    if (!animationNames.some((n) => n.startsWith(prefix))) {
      fail(`Missing required animation: ${prefix}*`);
    }
  }

  const forbidden = ["TestAction"];
  for (const bad of forbidden) {
    if (animationNames.includes(bad)) {
      fail(`Forbidden animation present in GLB: ${bad}`);
    }
  }

  if (process.exitCode) return;

  validateLoopSeams(json, bin);

  if (process.exitCode) return;
  console.log("✓ Glyph assets validated");
}

try {
  main();
} catch (err) {
  fail(err instanceof Error ? err.message : String(err));
}

