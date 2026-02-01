import { config } from "dotenv";

config();

const parseNumber = (value: string | undefined, fallback: number) => {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const env = {
  PORT: parseNumber(process.env.OPENRCT2_ADAPTER_PORT || process.env.PORT, 9877),
  MODE: process.env.OPENRCT2_MODE || "",
  RPC_HOST: process.env.OPENRCT2_RPC_HOST || "127.0.0.1",
  RPC_PORT: parseNumber(process.env.OPENRCT2_RPC_PORT, 9876),
  RPC_AUTH_TOKEN: process.env.OPENRCT2_RPC_AUTH_TOKEN || "",
  RPC_PORT_BASE: parseNumber(process.env.OPENRCT2_RPC_PORT_BASE, 9876),
  DISPLAY_BASE: parseNumber(process.env.OPENRCT2_DISPLAY_BASE, 99),
  MAX_SESSIONS: parseNumber(process.env.OPENRCT2_MAX_SESSIONS, 2),
  SESSION_TTL_SECONDS: parseNumber(process.env.OPENRCT2_SESSION_TTL_SECONDS, 3600),
  RUNTIME_ROOT: process.env.OPENRCT2_RUNTIME_ROOT || "/tmp/bb-rct-runtime",
  RCT2_ASSET_ROOT: process.env.OPENRCT2_RCT2_ASSET_ROOT || "/tmp/bb-rct-assets",
  RCT2_DATA_PATH: process.env.OPENRCT2_RCT2_DATA_PATH || "",
  OPENRCT2_DATA_PATH: process.env.OPENRCT2_DATA_PATH || "",
  OPENRCT2_BIN: process.env.OPENRCT2_BIN || "openrct2",
  FFMPEG_BIN: process.env.OPENRCT2_FFMPEG_BIN || "ffmpeg",
  XVFB_BIN: process.env.OPENRCT2_XVFB_BIN || "Xvfb",
  STREAM_WIDTH: parseNumber(process.env.OPENRCT2_STREAM_WIDTH, 1280),
  STREAM_HEIGHT: parseNumber(process.env.OPENRCT2_STREAM_HEIGHT, 720),
  STREAM_FPS: parseNumber(process.env.OPENRCT2_STREAM_FPS, 30),
  STREAM_VIDEO_KBPS: parseNumber(process.env.OPENRCT2_STREAM_VIDEO_KBPS, 2000),
  STREAM_AUDIO_KBPS: parseNumber(process.env.OPENRCT2_STREAM_AUDIO_KBPS, 96),
};
