export type LogLevel = "error" | "warn" | "info";

export type LogStats = {
  total: number;
  error: number;
  warn: number;
};

export function initialStats(): LogStats {
  return { total: 0, error: 0, warn: 0 };
}

export function detectLogLevel(line: string): LogLevel {
  const lower = line.toLowerCase();
  if (lower.includes("error")) return "error";
  if (lower.includes("warn")) return "warn";
  return "info";
}

export function accumulateStats(lines: string[]): LogStats {
  const next = initialStats();
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    next.total += 1;
    const level = detectLogLevel(trimmed);
    if (level === "error") next.error += 1;
    if (level === "warn") next.warn += 1;
  }
  return next;
}

export function findMatches(lines: string[], query: string): number[] {
  if (!query) return [];
  const q = query.toLowerCase();
  const matches: number[] = [];
  lines.forEach((line, index) => {
    if (line.toLowerCase().includes(q)) {
      matches.push(index);
    }
  });
  return matches;
}

export function moveMatchIndex(
  matches: number[],
  currentIndex: number,
  direction: 1 | -1
): number {
  if (matches.length === 0) return 0;
  const normalized = ((currentIndex + direction) % matches.length + matches.length) % matches.length;
  return normalized;
}

export function getSelectionRange(
  start?: number | null,
  end?: number | null
): [number, number] | null {
  if (start === null || start === undefined) return null;
  if (end === null || end === undefined) return null;
  return start <= end ? [start, end] : [end, start];
}

