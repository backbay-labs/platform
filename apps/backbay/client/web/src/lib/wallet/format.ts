export function formatUnits(value: bigint, decimals: number, precision = 4): string {
  const divisor = 10n ** BigInt(decimals);
  const whole = value / divisor;
  const fraction = value % divisor;
  if (precision === 0) {
    return whole.toString();
  }
  const padded = fraction.toString().padStart(decimals, '0').slice(0, precision);
  return `${whole.toString()}.${padded}`;
}

export function parseUnits(value: string, decimals: number): bigint {
  const sanitized = value.trim();
  if (!sanitized) {
    throw new Error('Amount is required');
  }
  const [whole, fraction = ''] = sanitized.split('.');
  if (whole === '' && fraction === '') {
    throw new Error('Invalid amount');
  }
  const cleanWhole = whole.replace(/^0+/, '') || '0';
  const cleanFraction = fraction.padEnd(decimals, '0').slice(0, decimals);
  if (!/^\d+$/.test(cleanWhole) || (cleanFraction && !/^\d+$/.test(cleanFraction))) {
    throw new Error('Invalid amount');
  }
  const base = 10n ** BigInt(decimals);
  const wholeValue = BigInt(cleanWhole) * base;
  const fractionValue = cleanFraction ? BigInt(cleanFraction) : 0n;
  return wholeValue + fractionValue;
}

export function toNumberSafe(value: string): number {
  const parsed = Number.parseFloat(value);
  if (Number.isNaN(parsed)) return 0;
  return parsed;
}
