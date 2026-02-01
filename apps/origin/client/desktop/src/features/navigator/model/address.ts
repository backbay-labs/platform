import type { Realm, Structure } from "@/features/realm/types";

const CYNTRA_PREFIX = "cyntra://";

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s._-]/g, "")
    .replace(/[\s._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function buildRealmRef(realm: Realm): string {
  const owner = slugify(realm.ownerUsername || realm.ownerId || "local");
  return `u/${owner || "local"}`;
}

export function buildRealmAddress(realm: Realm): string {
  return `cyntra://realm/${buildRealmRef(realm)}`;
}

export function buildStructureAddress(realm: Realm, structureId: string): string {
  return `${buildRealmAddress(realm)}/structure/${structureId}`;
}

export function buildIssueAddress(realm: Realm, issueId: string): string {
  return `${buildRealmAddress(realm)}/issue/${issueId}`;
}

export function buildWorkcellAddress(realm: Realm, workcellId: string): string {
  return `${buildRealmAddress(realm)}/workcell/${workcellId}`;
}

export function parseStructureIdFromAddress(address: string): string | null {
  if (!address.startsWith(CYNTRA_PREFIX)) return null;
  const withoutPrefix = address.replace(/^cyntra:\/\/realm\//i, "");
  const path = withoutPrefix.split(/[?#]/)[0];
  const segments = path.split("/").filter(Boolean);
  for (let i = 0; i < segments.length - 1; i += 1) {
    if (segments[i] === "structure") {
      return decodeURIComponent(segments[i + 1]);
    }
  }
  return null;
}

function normalizeHandle(value: string): string {
  return slugify(value.replace(/^@/, "").trim());
}

export function resolveHandleToStructureId(handle: string, realm: Realm): string | null {
  const normalized = normalizeHandle(handle);
  if (!normalized) return null;

  const direct = realm.structures.find(
    (structure) =>
      normalizeHandle(structure.id) === normalized ||
      normalizeHandle(structure.name) === normalized
  );
  if (direct) return direct.id;

  if (handle.includes(".")) {
    const tail = normalizeHandle(handle.split(".").pop() || "");
    if (!tail) return null;
    const tailMatch = realm.structures.find(
      (structure) =>
        normalizeHandle(structure.id) === tail ||
        normalizeHandle(structure.name) === tail
    );
    return tailMatch?.id ?? null;
  }

  return null;
}

export function resolveStructureIdFromInput(input: string, realm: Realm): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("@")) {
    return resolveHandleToStructureId(trimmed, realm);
  }

  if (trimmed.startsWith("structure:")) {
    const value = trimmed.split(":").slice(1).join(":");
    if (!value) return null;
    const normalized = normalizeHandle(value);
    const match = realm.structures.find(
      (structure) =>
        normalizeHandle(structure.id) === normalized ||
        normalizeHandle(structure.name) === normalized
    );
    return match?.id ?? null;
  }

  const structureId = parseStructureIdFromAddress(trimmed);
  if (structureId) return structureId;

  return null;
}

export function resolveStructureFromInput(
  input: string,
  realm: Realm
): Structure | null {
  const id = resolveStructureIdFromInput(input, realm);
  if (!id) return null;
  return realm.structures.find((structure) => structure.id === id) ?? null;
}
