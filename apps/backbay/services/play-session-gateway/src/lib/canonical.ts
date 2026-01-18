export function canonicalize(value: unknown, path = "$" ): string {
  if (value === null) return "null";
  if (value === undefined) throw new Error(`CCJ: undefined at ${path}`);

  if (Array.isArray(value)) {
    const items = value.map((item, idx) => canonicalize(item, `${path}[${idx}]`));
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
      const val = record[key];
      if (val === undefined) continue;
      pairs.push(`${JSON.stringify(key)}:${canonicalize(val, `${path}.${key}`)}`);
    }
    return `{${pairs.join(",")}}`;
  }

  if (typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new Error(`CCJ: non-finite number at ${path}`);
    }
    return JSON.stringify(value);
  }
  if (typeof value === "boolean") return value ? "true" : "false";

  throw new Error(`CCJ: unsupported type at ${path}`);
}
