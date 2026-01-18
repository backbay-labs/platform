import { config } from "dotenv";

config();

const parseNumber = (value: string | undefined, fallback: number) => {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

export const env = {
  PORT: parseNumber(process.env.OPENRCT2_RPC_PORT || process.env.PORT, 9876),
  CONTROL_URL: process.env.OPENRCT2_CONTROL_URL || "",
  CONTROL_TOKEN: process.env.OPENRCT2_CONTROL_TOKEN || "",
};
