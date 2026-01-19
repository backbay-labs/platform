import { describe, expect, it } from 'vitest';
import { diffLines } from '../utils/diff';

describe('diffLines', () => {
  it('marks additions and removals', () => {
    const diff = diffLines('A\nB\nC', 'A\nC\nD');

    expect(diff).toEqual([
      { type: 'same', value: 'A' },
      { type: 'remove', value: 'B' },
      { type: 'same', value: 'C' },
      { type: 'add', value: 'D' },
    ]);
  });

  it('handles full replacements', () => {
    const diff = diffLines('Old line', 'New line');

    expect(diff).toEqual([
      { type: 'add', value: 'New line' },
      { type: 'remove', value: 'Old line' },
    ]);
  });
});
