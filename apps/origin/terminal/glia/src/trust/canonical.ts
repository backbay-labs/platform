/**
 * Canonical JSON (CCJ v1 / RFC 8785 JCS)
 *
 * Deterministic JSON stringification for hashing/signatures:
 * - Sort object keys lexicographically
 * - Preserve array order
 * - Use ECMAScript JSON number/string escaping via JSON.stringify
 *
 * IMPORTANT: Do NOT rely on JSON.stringify to preserve object key order.
 */

export function canonicalize(value: unknown): string {
  return canonicalizeValue(value)
}

function canonicalizeValue(value: unknown, path = "$"): string {
  if (value === null) return "null"
  if (value === undefined) throw new Error(`CCJ: undefined is not valid JSON at ${path}`)

  if (Array.isArray(value)) {
    const items = value.map((v, i) => canonicalizeValue(v, `${path}[${i}]`))
    return `[${items.join(",")}]`
  }

  if (typeof value === "object") {
    // Reject non-plain objects (Date, Map, Buffer, etc.) to keep hashing predictable.
    const proto = Object.getPrototypeOf(value)
    if (proto !== Object.prototype && proto !== null) {
      throw new Error(`CCJ: non-plain object at ${path}`)
    }

    const record = value as Record<string, unknown>
    const keys = Object.keys(record).sort()

    const pairs: string[] = []
    for (const key of keys) {
      const v = record[key]
      // Treat undefined as absent (JSON.stringify omits undefined object properties).
      if (v === undefined) continue
      pairs.push(`${JSON.stringify(key)}:${canonicalizeValue(v, `${path}.${key}`)}`)
    }
    return `{${pairs.join(",")}}`
  }

  if (typeof value === "string") return JSON.stringify(value)

  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error(`CCJ: non-finite number at ${path}`)
    return JSON.stringify(value)
  }

  if (typeof value === "boolean") return value ? "true" : "false"

  if (typeof value === "bigint") throw new Error(`CCJ: bigint is not valid JSON at ${path}`)
  if (typeof value === "function" || typeof value === "symbol") throw new Error(`CCJ: unsupported type at ${path}`)

  throw new Error(`CCJ: unsupported type at ${path}: ${typeof value}`)
}

