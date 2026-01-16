/**
 * Text to Seed Hashing
 * Converts intention text into deterministic seed
 */

/**
 * SHA-256 hash (browser native)
 */
export async function sha256(message: string): Promise<string> {
  const msgBuffer = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Convert intention text to numeric seed
 * Uses first 8 bytes of SHA-256 hash
 */
export async function intentionToSeed(intention: string): Promise<string> {
  // Normalize: lowercase, trim, collapse whitespace
  const normalized = intention
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');

  const hash = await sha256(normalized);

  // Take first 16 hex chars (64 bits)
  return hash.slice(0, 16);
}

/**
 * Synchronous seed generation (for immediate use)
 * Uses djb2 variant - less secure but instant
 */
export function intentionToSeedSync(intention: string): string {
  const normalized = intention
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');

  // djb2 hash
  let h1 = 5381;
  let h2 = 52711;

  for (let i = 0; i < normalized.length; i++) {
    const c = normalized.charCodeAt(i);
    h1 = ((h1 << 5) + h1) ^ c;
    h2 = ((h2 << 5) + h2) ^ c;
  }

  // Combine into hex string
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');

  return part1 + part2;
}

/**
 * Generate daily seed from date
 */
export function getDailySeed(date?: Date): string {
  const d = date || new Date();
  const dateStr = d.toISOString().split('T')[0]; // YYYY-MM-DD
  return intentionToSeedSync(`backbay:daily:${dateStr}`);
}

/**
 * Validate seed format
 */
export function isValidSeed(seed: string): boolean {
  return /^[0-9a-f]{16}$/i.test(seed);
}

/**
 * Parse seed to number for PRNG
 */
export function seedToNumber(seed: string): number {
  // Use first 8 hex chars (32 bits)
  return parseInt(seed.slice(0, 8), 16);
}

/**
 * Generate random seed
 */
export function randomSeed(): string {
  const array = new Uint8Array(8);
  crypto.getRandomValues(array);
  return Array.from(array)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}
