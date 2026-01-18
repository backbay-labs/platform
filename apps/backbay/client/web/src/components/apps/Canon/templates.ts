'use client';

import type { OutlineItem, WriterTemplate } from './types';

const OUTLINE_BASE: OutlineItem[] = [
  {
    id: 'outline-setup',
    title: 'Setup',
    summary: 'Introduce the protagonist, setting, and core tension.',
    order: 1,
  },
  {
    id: 'outline-inciting',
    title: 'Inciting Incident',
    summary: 'The event that forces the protagonist to act.',
    order: 2,
  },
  {
    id: 'outline-midpoint',
    title: 'Midpoint Shift',
    summary: 'A revelation or reversal that raises the stakes.',
    order: 3,
  },
  {
    id: 'outline-climax',
    title: 'Climax',
    summary: 'Final confrontation and resolution of the core conflict.',
    order: 4,
  },
];

export const CANON_TEMPLATES: WriterTemplate[] = [
  {
    id: 'screenplay-starter',
    name: 'Screenplay Starter',
    description: 'Sluglines, action beats, and dialogue formatting.',
    output_format: 'screenplay',
    document_type: 'script',
    content: `FADE IN:

EXT. CITY STREET - NIGHT

Rain hammers the neon-lit pavement. A lone FIGURE steps from the shadows.

                      FIGURE
          (under breath)
        Tonight, the city tells the truth.

SMASH CUT TO:`,
    outline: OUTLINE_BASE,
  },
  {
    id: 'outline-blueprint',
    name: 'Outline Blueprint',
    description: 'Structured beats for a clear narrative spine.',
    output_format: 'screenplay',
    document_type: 'outline',
    content: `# Outline Blueprint

## Setup
- Establish the protagonist and their ordinary world.

## Inciting Incident
- A disruptive event shifts the protagonist into action.

## Midpoint
- A revelation reframes the protagonist's goal.

## Climax
- Final confrontation and resolution.`,
    outline: OUTLINE_BASE,
  },
  {
    id: 'research-brief',
    name: 'Research Brief',
    description: 'Summarize sources, claims, and open questions.',
    output_format: 'research_paper',
    document_type: 'research',
    content: `# Research Brief

## Summary
- What is the core question we need to answer?

## Sources
- Source 1: Key insight
- Source 2: Key insight

## Gaps
- What do we still need to verify?`,
    outline: [
      { id: 'research-summary', title: 'Summary', summary: 'Define the research question.', order: 1 },
      { id: 'research-sources', title: 'Sources', summary: 'Catalog references and notes.', order: 2 },
      { id: 'research-gaps', title: 'Open Questions', summary: 'Identify missing evidence.', order: 3 },
    ],
  },
];
