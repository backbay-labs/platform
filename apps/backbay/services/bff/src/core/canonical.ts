import { createHash } from "crypto";

/**
 * Canonicalize a JSON value for deterministic hashing/signatures.
 *
 * CCJ v1 = RFC 8785 (JCS). After key-sorting, ECMAScript `JSON.stringify()`
 * provides the required number formatting and string escaping.
 *
 * Important: do NOT rely on `JSON.stringify()` to preserve object key order.
 * JavaScript enumerates "array index" keys (e.g. "2", "10") in numeric order,
 * which would violate JCS lexicographic sorting. We therefore render objects
 * manually.
 */
export function canonicalize(value: unknown): string {
  return canonicalizeValue(value);
}

function canonicalizeValue(value: unknown, path = "$"): string {
  if (value === null) return "null";
  if (value === undefined) throw new Error(`CCJ: undefined is not valid JSON at ${path}`);

  if (Array.isArray(value)) {
    const items = value.map((v, i) => canonicalizeValue(v, `${path}[${i}]`));
    return `[${items.join(",")}]`;
  }

  if (typeof value === "object") {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      throw new Error(`CCJ: non-plain object at ${path}`);
    }

    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    const pairs: string[] = [];

    for (const key of keys) {
      const v = record[key];
      if (v === undefined) continue;
      pairs.push(`${JSON.stringify(key)}:${canonicalizeValue(v, `${path}.${key}`)}`);
    }

    return `{${pairs.join(",")}}`;
  }

  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error(`CCJ: non-finite number at ${path}`);
    return JSON.stringify(value);
  }
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "bigint") throw new Error(`CCJ: bigint is not valid JSON at ${path}`);
  if (typeof value === "function" || typeof value === "symbol") throw new Error(`CCJ: unsupported type at ${path}`);

  throw new Error(`CCJ: unsupported type at ${path}: ${typeof value}`);
}

export function sha256Hex(data: string | Uint8Array): `0x${string}` {
  const bytes = typeof data === "string" ? Buffer.from(data, "utf8") : Buffer.from(data);
  return `0x${createHash("sha256").update(bytes).digest("hex")}`;
}

