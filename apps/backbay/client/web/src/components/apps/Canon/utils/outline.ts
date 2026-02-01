'use client';

import type { OutlineItem } from '../types';

function normalizeLine(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

export function formatOutlineToDraft(outline: OutlineItem[]): string {
  const sections = [...outline].sort((a, b) => a.order - b.order);
  return sections
    .map((section) => {
      const title = normalizeLine(section.title || 'Untitled Section');
      const summary = normalizeLine(section.summary || '');
      if (!summary) {
        return `## ${title}`;
      }
      return `## ${title}\n${summary}`;
    })
    .join('\n\n');
}
