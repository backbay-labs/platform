import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import path from "node:path";

config();

const parseNumber = (value: string | undefined, fallback: number) => {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const resolvePath = (value: string | undefined, fallbackRelative: string) => {
  if (value) return value;
  const root = fileURLToPath(new URL("../../", import.meta.url));
  return path.resolve(root, fallbackRelative);
};

export const env = {
  PORT: parseNumber(process.env.BBDOOM_RPC_PORT || process.env.PORT, 9888),
  MODE: process.env.BBDOOM_MODE || "mock",
  RUNTIME_ROOT: resolvePath(process.env.BBDOOM_RUNTIME_ROOT, "runtime"),
  RECEIPTS_ROOT: resolvePath(process.env.BBDOOM_RECEIPTS_ROOT, "receipts"),
  GZDOOM_BIN: process.env.GZDOOM_BIN || "",
  FREEDOOM_IWAD: process.env.FREEDOOM_IWAD || "",
  BB_DOOM_MOD: process.env.BBDOOM_MOD || resolvePath(undefined, "mod/bb_doom.pk3"),
  ACTION_DELAY_MS: parseNumber(process.env.BBDOOM_ACTION_DELAY_MS, 120),
};
