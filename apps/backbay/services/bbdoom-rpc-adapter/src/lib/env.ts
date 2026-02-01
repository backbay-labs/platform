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
  SESSION_TTL_SECONDS: parseNumber(process.env.BBDOOM_SESSION_TTL_SECONDS, 3600),
  GZDOOM_BIN: process.env.GZDOOM_BIN || "",
  FREEDOOM_IWAD: process.env.FREEDOOM_IWAD || "",
  BB_DOOM_MOD: process.env.BBDOOM_MOD || resolvePath(undefined, "mod/bb_doom.pk3"),
  ACTION_DELAY_MS: parseNumber(process.env.BBDOOM_ACTION_DELAY_MS, 120),
  READY_TIMEOUT_MS: parseNumber(process.env.BBDOOM_READY_TIMEOUT_MS, 15000),
  GZDOOM_ARGS: process.env.BBDOOM_GZDOOM_ARGS || "",
  // Streaming config (Xvfb + ffmpeg)
  FFMPEG_BIN: process.env.BBDOOM_FFMPEG_BIN || "ffmpeg",
  XVFB_BIN: process.env.BBDOOM_XVFB_BIN || "Xvfb",
  DISPLAY_BASE: parseNumber(process.env.BBDOOM_DISPLAY_BASE, 99),
  STREAM_WIDTH: parseNumber(process.env.BBDOOM_STREAM_WIDTH, 1280),
  STREAM_HEIGHT: parseNumber(process.env.BBDOOM_STREAM_HEIGHT, 720),
  STREAM_FPS: parseNumber(process.env.BBDOOM_STREAM_FPS, 30),
  STREAM_VIDEO_KBPS: parseNumber(process.env.BBDOOM_STREAM_VIDEO_KBPS, 2000),
  STREAM_AUDIO_KBPS: parseNumber(process.env.BBDOOM_STREAM_AUDIO_KBPS, 96),
};
