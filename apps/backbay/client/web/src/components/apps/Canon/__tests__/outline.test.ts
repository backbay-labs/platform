import { describe, expect, it } from 'vitest';
import { formatOutlineToDraft } from '../utils/outline';
import type { OutlineItem } from '../types';

describe('formatOutlineToDraft', () => {
  it('sorts by order and formats sections', () => {
    const outline: OutlineItem[] = [
      { id: 'b', title: 'Second', summary: '  Some summary  ', order: 2 },
      { id: 'a', title: 'First', summary: '', order: 1 },
    ];

    const result = formatOutlineToDraft(outline);

    expect(result).toBe('## First\n\n## Second\nSome summary');
  });

  it('uses a fallback title when missing', () => {
    const outline: OutlineItem[] = [
      { id: 'x', title: '', summary: '  One   two ', order: 1 },
    ];

    const result = formatOutlineToDraft(outline);

    expect(result).toBe('## Untitled Section\nOne two');
  });
});
