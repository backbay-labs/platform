import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { env } from "./env";

export interface AssetPackRecord {
  asset_pack_hash: string;
  asset_pack_id: string;
  label?: string;
  source_path?: string;
  stored_at: string;
  manifest_path: string;
  valid: boolean;
  validation_errors: string[];
}

const assets = new Map<string, AssetPackRecord>();

export async function importAssetPackFromPath(options: { sourcePath: string; label?: string }) {
  await ensureRoot();
  const stat = await fs.stat(options.sourcePath);
  if (!stat.isDirectory()) {
    throw new Error("source_path must be a directory");
  }

  const hash = createHash("sha256")
    .update(options.sourcePath)
    .update(String(stat.mtimeMs))
    .update(String(stat.size))
    .digest("hex");

  const assetId = `rct2-${hash.slice(0, 8)}`;
  const assetDir = path.join(env.PLAY_ASSET_ROOT, hash);
  await fs.mkdir(assetDir, { recursive: true });

  const manifest = {
    asset_pack_hash: `0x${hash}`,
    asset_pack_id: assetId,
    label: options.label ?? null,
    source_path: options.sourcePath,
    stored_at: new Date().toISOString(),
  };
  const manifestPath = path.join(assetDir, "manifest.json");
  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));

  const validation = await validateRct2Assets(options.sourcePath);

  const record: AssetPackRecord = {
    asset_pack_hash: manifest.asset_pack_hash,
    asset_pack_id: assetId,
    label: options.label,
    source_path: options.sourcePath,
    stored_at: manifest.stored_at,
    manifest_path: manifestPath,
    valid: validation.valid,
    validation_errors: validation.errors,
  };
  assets.set(record.asset_pack_hash, record);
  return record;
}

export async function uploadAssetPackFromZip(options: {
  filename: string;
  buffer: Buffer;
  label?: string;
}) {
  await ensureRoot();

  const hash = createHash("sha256").update(options.buffer).digest("hex");
  const assetId = `rct2-${hash.slice(0, 8)}`;
  const assetDir = path.join(env.PLAY_ASSET_ROOT, hash);
  await fs.mkdir(assetDir, { recursive: true });

  const zipName = sanitizeFilename(options.filename || `${assetId}.zip`);
  const zipPath = path.join(assetDir, zipName);
  await fs.writeFile(zipPath, options.buffer);

  await extractZip(zipPath, assetDir);

  const manifest = {
    asset_pack_hash: `0x${hash}`,
    asset_pack_id: assetId,
    label: options.label ?? null,
    stored_at: new Date().toISOString(),
  };
  const manifestPath = path.join(assetDir, "manifest.json");
  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2));

  const validation = await validateRct2Assets(assetDir);

  const record: AssetPackRecord = {
    asset_pack_hash: manifest.asset_pack_hash,
    asset_pack_id: assetId,
    label: options.label,
    stored_at: manifest.stored_at,
    manifest_path: manifestPath,
    valid: validation.valid,
    validation_errors: validation.errors,
  };
  assets.set(record.asset_pack_hash, record);
  return record;
}

export function getAssetPack(hash: string) {
  if (assets.has(hash)) return assets.get(hash);
  const normalized = hash.startsWith("0x") ? hash : `0x${hash}`;
  return assets.get(normalized);
}

async function ensureRoot() {
  await fs.mkdir(env.PLAY_ASSET_ROOT, { recursive: true });
}

function sanitizeFilename(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

async function extractZip(zipPath: string, dest: string) {
  await fs.mkdir(dest, { recursive: true });
  await new Promise<void>((resolve, reject) => {
    const child = spawn("unzip", ["-q", "-o", zipPath, "-d", dest], {
      stdio: "ignore",
    });
    child.on("error", (error) => reject(error));
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`unzip failed with code ${code ?? "unknown"}`));
      }
    });
  });
}

async function validateRct2Assets(root: string) {
  const errors: string[] = [];
  const dataOk = await existsAny([
    path.join(root, "Data", "g1.dat"),
    path.join(root, "data", "g1.dat"),
  ]);
  if (!dataOk) {
    errors.push("Missing Data/g1.dat");
  }

  const objOk = await existsAny([
    path.join(root, "ObjData"),
    path.join(root, "objdata"),
  ]);
  if (!objOk) {
    errors.push("Missing ObjData directory");
  }

  const scenariosOk = await existsAny([
    path.join(root, "Scenarios"),
    path.join(root, "scenarios"),
  ]);
  if (!scenariosOk) {
    errors.push("Missing Scenarios directory");
  }

  return { valid: errors.length === 0, errors };
}

async function existsAny(paths: string[]) {
  for (const entry of paths) {
    try {
      await fs.access(entry);
      return true;
    } catch {
      // ignore
    }
  }
  return false;
}
