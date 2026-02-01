import type { AppId } from "../plugins/types";

export type AppStateMigrationFn = (state: unknown) => unknown;

interface AppStateMigration {
  from: number;
  to: number;
  migrate: AppStateMigrationFn;
}

const migrationsByAppId = new Map<AppId, AppStateMigration[]>();

export function registerAppStateMigration(params: {
  appId: AppId;
  from: number;
  to: number;
  migrate: AppStateMigrationFn;
}): void {
  const { appId, from, to, migrate } = params;
  const list = migrationsByAppId.get(appId) ?? [];
  list.push({ from, to, migrate });
  migrationsByAppId.set(appId, list);
}

function findMigrationPath(params: {
  migrations: AppStateMigration[];
  from: number;
  to: number;
}): AppStateMigration[] | null {
  const { migrations, from, to } = params;
  const byFrom = new Map<number, AppStateMigration[]>();
  for (const m of migrations) {
    const list = byFrom.get(m.from) ?? [];
    list.push(m);
    byFrom.set(m.from, list);
  }

  const queue: number[] = [from];
  const visited = new Set<number>([from]);
  const prev = new Map<number, { prev: number; via: AppStateMigration }>();

  while (queue.length > 0) {
    const v = queue.shift();
    if (v == null) break;
    if (v === to) break;

    const outgoing = byFrom.get(v) ?? [];
    for (const edge of outgoing) {
      if (visited.has(edge.to)) continue;
      visited.add(edge.to);
      prev.set(edge.to, { prev: v, via: edge });
      queue.push(edge.to);
      if (edge.to === to) break;
    }
  }

  if (!prev.has(to)) return null;

  const path: AppStateMigration[] = [];
  let cur = to;
  while (cur !== from) {
    const p = prev.get(cur);
    if (!p) return null;
    path.unshift(p.via);
    cur = p.prev;
  }

  return path;
}

export function migrateAppState(
  appId: AppId,
  envelope: { version: number; data: unknown },
  targetVersion: number
): { version: number; data: unknown } | null {
  if (envelope.version === targetVersion) return envelope;
  const migrations = migrationsByAppId.get(appId);
  if (!migrations || migrations.length === 0) return null;

  const path = findMigrationPath({ migrations, from: envelope.version, to: targetVersion });
  if (!path) return null;

  try {
    let data: unknown = envelope.data;
    let version = envelope.version;
    for (const step of path) {
      data = step.migrate(data);
      version = step.to;
    }
    return { version, data };
  } catch {
    return null;
  }
}

