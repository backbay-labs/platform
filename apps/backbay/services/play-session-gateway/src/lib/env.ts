import { config } from "dotenv";

config();

const parseNumber = (value: string | undefined, fallback: number) => {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const env = {
  PORT: parseNumber(process.env.PLAY_GATEWAY_PORT || process.env.PORT, 7345),
  AEGIS_SOCKET_PATH: process.env.AEGIS_SOCKET_PATH || "/run/aegis/aegis.sock",
  GAME_RPC_URL: process.env.GAME_RPC_URL || process.env.OPENRCT2_RPC_URL || "http://127.0.0.1:9876/rpc",
  OPENRCT2_RPC_URL: process.env.OPENRCT2_RPC_URL || "",
  BBDOOM_RPC_URL: process.env.BBDOOM_RPC_URL || "",
  LIVEKIT_URL: process.env.LIVEKIT_URL || "",
  LIVEKIT_API_KEY: process.env.LIVEKIT_API_KEY || "",
  LIVEKIT_API_SECRET: process.env.LIVEKIT_API_SECRET || "",
  CAPABILITY_PRIVATE_KEY: process.env.PLAY_CAPABILITY_PRIVATE_KEY || "",
  CAPABILITY_PUBLIC_KEY: process.env.PLAY_CAPABILITY_PUBLIC_KEY || "",
  CAPABILITY_TTL_SECONDS: parseNumber(process.env.PLAY_CAPABILITY_TTL_SECONDS, 900),
  PLAY_SESSION_TTL_SECONDS: parseNumber(process.env.PLAY_SESSION_TTL_SECONDS, 3600),
  ALLOWED_EGRESS_DOMAINS: (process.env.PLAY_ALLOWED_EGRESS_DOMAINS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean),
  CONTROL_API_HASH: process.env.PLAY_CONTROL_API_HASH || "",
  RECEIPT_PUBLISH_MODE: process.env.PLAY_RECEIPT_PUBLISH_MODE || "manual",
  MEMBRANE_URL: process.env.MEMBRANE_URL || "",
  PLAY_ASSET_ROOT: process.env.PLAY_ASSET_ROOT || "/tmp/backbay-play-assets",
  PLAY_RECEIPT_ROOT: process.env.PLAY_RECEIPT_ROOT || "/tmp/backbay-play-receipts",
};
