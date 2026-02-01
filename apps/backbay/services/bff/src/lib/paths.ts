import { existsSync } from "node:fs";
import path from "node:path";
import { env } from "./env";

export function findRepoRoot(startDir: string = process.cwd()): string {
  let current = path.resolve(startDir);
  for (let i = 0; i < 12; i++) {
    const hasCyntra = existsSync(path.join(current, ".cyntra"));
    const hasPackageJson = existsSync(path.join(current, "package.json"));
    if (hasCyntra && hasPackageJson) return current;

    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return path.resolve(startDir);
}

export function resolveCyntraRunsDir(): string {
  const root = findRepoRoot();
  const configured = env.CYNTRA_RUNS_DIR?.trim();
  if (!configured) return path.join(root, ".cyntra", "runs");
  return path.isAbsolute(configured) ? configured : path.resolve(root, configured);
}

