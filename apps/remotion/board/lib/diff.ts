/**
 * Simple structural JSON diff utility.
 *
 * Walks two JSON-compatible values recursively and produces a flat list
 * of diff entries describing what was added, removed, or changed between
 * the two structures.
 */

export interface DiffEntry {
  /** Dot-separated path to the differing value (e.g. "stats.0.value") */
  path: string;
  type: "added" | "removed" | "changed";
  oldValue?: unknown;
  newValue?: unknown;
}

/**
 * Compare two JSON-compatible values and return a list of structural differences.
 *
 * @param a - The "old" / baseline value
 * @param b - The "new" / updated value
 * @returns An array of diff entries describing all differences
 */
export function diffJson(a: unknown, b: unknown): DiffEntry[] {
  const entries: DiffEntry[] = [];
  walk(a, b, "", entries);
  return entries;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function walk(
  a: unknown,
  b: unknown,
  currentPath: string,
  entries: DiffEntry[],
): void {
  // Both are plain objects -- recurse into keys
  if (isPlainObject(a) && isPlainObject(b)) {
    const allKeys = Array.from(new Set([...Object.keys(a), ...Object.keys(b)]));
    for (const key of allKeys) {
      const childPath = currentPath ? `${currentPath}.${key}` : key;
      const inA = key in a;
      const inB = key in b;

      if (inA && !inB) {
        entries.push({ path: childPath, type: "removed", oldValue: a[key] });
      } else if (!inA && inB) {
        entries.push({ path: childPath, type: "added", newValue: b[key] });
      } else {
        walk(a[key], b[key], childPath, entries);
      }
    }
    return;
  }

  // Both are arrays -- recurse by index
  if (Array.isArray(a) && Array.isArray(b)) {
    const maxLen = Math.max(a.length, b.length);
    for (let i = 0; i < maxLen; i++) {
      const childPath = currentPath ? `${currentPath}.${i}` : String(i);
      if (i >= a.length) {
        entries.push({ path: childPath, type: "added", newValue: b[i] });
      } else if (i >= b.length) {
        entries.push({ path: childPath, type: "removed", oldValue: a[i] });
      } else {
        walk(a[i], b[i], childPath, entries);
      }
    }
    return;
  }

  // Leaf comparison
  if (!Object.is(a, b)) {
    const path = currentPath || "(root)";
    if (a === undefined) {
      entries.push({ path, type: "added", newValue: b });
    } else if (b === undefined) {
      entries.push({ path, type: "removed", oldValue: a });
    } else {
      entries.push({ path, type: "changed", oldValue: a, newValue: b });
    }
  }
}
