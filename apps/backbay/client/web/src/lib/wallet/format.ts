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

export function toNumberSafe(value: string): number {
  const parsed = Number.parseFloat(value);
  if (Number.isNaN(parsed)) return 0;
  return parsed;
}
