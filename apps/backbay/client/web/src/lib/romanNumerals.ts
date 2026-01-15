const ROMAN_NUMERALS: [number, string][] = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

export function toRomanNumeral(num: number): string {
  if (num <= 0 || num > 3999) return String(num);

  let result = '';
  let remaining = num;

  for (const [value, numeral] of ROMAN_NUMERALS) {
    while (remaining >= value) {
      result += numeral;
      remaining -= value;
    }
  }

  return result;
}

export function formatTimeRoman(date: Date = new Date()): string {
  const hours = date.getHours();
  const minutes = date.getMinutes();

  // Handle midnight (0) as XII
  const displayHours = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;

  const romanHours = toRomanNumeral(displayHours);
  const romanMinutes = minutes === 0 ? '' : toRomanNumeral(minutes);

  return romanMinutes ? `${romanHours}:${romanMinutes}` : romanHours;
}

export function formatTime24Roman(date: Date = new Date()): string {
  const hours = date.getHours();
  const minutes = date.getMinutes();

  const romanHours = toRomanNumeral(hours === 0 ? 24 : hours);
  const romanMinutes = toRomanNumeral(minutes).padStart(2, 'I').slice(-2);

  // For minutes, we show as two digits in concept, but roman
  // So 5 -> V, 15 -> XV, etc. We just format it simply
  return `${romanHours}:${minutes < 10 ? '0' + minutes : minutes}`;
}

// For the clock, we use 24-hour format with Roman hours
export function formatClockRoman(date: Date = new Date()): string {
  const hours = date.getHours();
  const minutes = date.getMinutes();

  const romanHours = toRomanNumeral(hours === 0 ? 24 : hours);
  // For minutes, pad with leading zero in arabic numerals for readability
  const romanMinutes = toRomanNumeral(minutes);

  return `${romanHours}:${romanMinutes.padStart(1, '0')}`;
}
