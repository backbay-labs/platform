// CANON App Stub Data for Development

import type { CanonProject, Document, Entity, Link, AgentRun, VoiceProfile } from './types';

const sampleVoiceProfile: VoiceProfile = {
  id: 'voice-noir',
  name: 'Noir Detective',
  tone: 'cynical, world-weary, poetic',
  vocabulary_level: 'sophisticated',
  sentence_style: 'varied',
  examples: [
    'The city never sleeps, but it sure as hell dreams.',
    'She walked in like trouble on high heels.',
  ],
};

const sampleEntities: Entity[] = [
  {
    id: 'ent-001',
    type: 'character',
    name: 'Marcus Cole',
    description: 'A former detective turned private investigator. Haunted by a case that went wrong.',
    attributes: { age: 42, occupation: 'PI', arc: 'redemption' },
    first_appearance: 'doc-001',
    position: { x: -80, y: -140 },
  },
  {
    id: 'ent-002',
    type: 'character',
    name: 'Elena Vance',
    description: 'Brilliant tech mogul with a hidden past. Hires Marcus for a seemingly simple case.',
    attributes: { age: 35, occupation: 'CEO', arc: 'revelation' },
    first_appearance: 'doc-001',
    position: { x: 80, y: -140 },
  },
  {
    id: 'ent-003',
    type: 'location',
    name: 'Neon District',
    description: 'The heart of the city. A maze of holographic ads, underground clubs, and corporate towers.',
    attributes: { type: 'urban', mood: 'cyberpunk noir' },
    first_appearance: 'doc-001',
    position: { x: 150, y: 20 },
  },
  {
    id: 'ent-004',
    type: 'event',
    name: 'The Blackout',
    description: 'A citywide power outage that lasted 72 hours. Something happened that night.',
    attributes: { date: '2089-03-15', casualties: 'unknown' },
    first_appearance: 'doc-002',
    position: { x: 40, y: 150 },
  },
  {
    id: 'ent-005',
    type: 'object',
    name: 'The Mirror Key',
    description: 'An encrypted data device that unlocks memories stored in the cloud.',
    attributes: { origin: 'unknown', power: 'memory access' },
    first_appearance: null,
    position: { x: -140, y: 40 },
  },
  {
    id: 'ent-006',
    type: 'theme',
    name: 'Identity vs. Memory',
    description: 'When memories can be bought, sold, and stolen, what defines who we are?',
    attributes: {},
    first_appearance: null,
    position: { x: -150, y: -40 },
  },
];

const sampleLinks: Link[] = [
  {
    id: 'link-001',
    type: 'relationship',
    source_id: 'ent-001',
    target_id: 'ent-002',
    description: 'Client relationship, but their past is connected',
  },
  {
    id: 'link-002',
    type: 'timeline',
    source_id: 'ent-004',
    target_id: 'ent-005',
    description: 'The Mirror Key was created during The Blackout',
  },
  {
    id: 'link-003',
    type: 'causality',
    source_id: 'ent-004',
    target_id: 'ent-001',
    description: 'The Blackout changed Marcus forever',
  },
  {
    id: 'link-004',
    type: 'evidence',
    source_id: 'ent-005',
    target_id: 'ent-006',
    description: 'The Mirror Key embodies the central theme',
  },
];

const sampleDocuments: Document[] = [
  {
    id: 'doc-001',
    name: 'Episode 1: The Client',
    type: 'script',
    content: `FADE IN:

INT. MARCUS'S OFFICE - NIGHT

Rain streaks down grimy windows. Holographic ads paint the room in shifting neon. MARCUS COLE (42) sits behind a desk cluttered with empty bottles and case files.

The door opens. ELENA VANCE (35) steps in. Expensive suit. Confident stride. Eyes that have seen things.

ELENA
Mr. Cole. I need you to find someone.

MARCUS
Everyone needs something. Sit down.

She doesn't.

ELENA
This is different. The person I'm looking for... is me.

Marcus reaches for his glass. Stops.

MARCUS
You better start from the beginning.

FADE TO:`,
    version: 3,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 5).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
    word_count: 127,
    outline: [
      { id: 'outline-ep1-hook', title: 'Hook', summary: 'Elena arrives with a mystery.', order: 1 },
      { id: 'outline-ep1-turn', title: 'Turn', summary: 'Marcus agrees to the case.', order: 2 },
    ],
    revisions: [
      {
        id: 'rev-doc-001-v3',
        document_id: 'doc-001',
        version: 3,
        content: `FADE IN:

INT. MARCUS'S OFFICE - NIGHT

Rain streaks down grimy windows. Holographic ads paint the room in shifting neon. MARCUS COLE (42) sits behind a desk cluttered with empty bottles and case files.

The door opens. ELENA VANCE (35) steps in. Expensive suit. Confident stride. Eyes that have seen things.

ELENA
Mr. Cole. I need you to find someone.

MARCUS
Everyone needs something. Sit down.

She doesn't.

ELENA
This is different. The person I'm looking for... is me.

Marcus reaches for his glass. Stops.

MARCUS
You better start from the beginning.

FADE TO:`,
        word_count: 127,
        created_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
      },
    ],
  },
  {
    id: 'doc-002',
    name: 'Episode 2: The Blackout',
    type: 'script',
    content: `FADE IN:

EXT. NEON DISTRICT - NIGHT (FLASHBACK - 2089)

The city HUMS with life. Millions of lights. Then—

DARKNESS.

Every light. Every screen. Every implant. Gone.

In the sudden silence, SCREAMS begin.

MARCUS (V.O.)
Three days. Seventy-two hours of darkness. They called it a glitch. A cascade failure.

(beat)

I call it the night everything changed.

CUT TO:`,
    version: 1,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
    word_count: 89,
    outline: [
      { id: 'outline-ep2-setup', title: 'Setup', summary: 'Blackout flashback and stakes.', order: 1 },
      { id: 'outline-ep2-turn', title: 'Turn', summary: 'Marcus frames the night as the turning point.', order: 2 },
    ],
    revisions: [
      {
        id: 'rev-doc-002-v1',
        document_id: 'doc-002',
        version: 1,
        content: `FADE IN:

EXT. NEON DISTRICT - NIGHT (FLASHBACK - 2089)

The city HUMS with life. Millions of lights. Then—

DARKNESS.

Every light. Every screen. Every implant. Gone.

In the sudden silence, SCREAMS begin.

MARCUS (V.O.)
Three days. Seventy-two hours of darkness. They called it a glitch. A cascade failure.

(beat)

I call it the night everything changed.

CUT TO:`,
        word_count: 89,
        created_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
      },
    ],
  },
  {
    id: 'doc-003',
    name: 'Character Bible',
    type: 'character_bible',
    content: `# MARCUS COLE

## Background
Former detective with the Neon District PD. Left the force after The Blackout. Now works as a private investigator, taking cases the police won't touch.

## Physical Description
- 42 years old
- Weathered face, grey at the temples
- Old-fashioned trench coat (synthetic, rain-resistant)
- Neural interface scar behind left ear (refuses upgrades)

## Personality
- Cynical but fundamentally decent
- Refuses to use memory tech (trauma from The Blackout)
- Drinks too much (bourbon, real, expensive)
- Still believes in truth, even when it hurts

## Arc
Redemption through helping Elena uncover the truth about The Blackout—and his own role in it.

---

# ELENA VANCE

## Background
CEO of MirrorTech, the company that revolutionized memory storage. Self-made billionaire. But her earliest memories are... wrong.

## Physical Description
- 35 years old
- Striking, composed
- Designer suits that cost more than Marcus's yearly rent
- Eyes that calculate every angle

## Personality
- Controlled, precise
- Doesn't trust easily (for good reason)
- Haunted by gaps in her memory
- Desperate enough to hire someone like Marcus

## Arc
Discovery that she's not who she thinks she is—and finding the strength to choose who she wants to be.`,
    version: 2,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 4).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 8).toISOString(),
    word_count: 267,
    outline: [
      { id: 'outline-marcus', title: 'Marcus Cole', summary: 'Background, traits, and arc.', order: 1 },
      { id: 'outline-elena', title: 'Elena Vance', summary: 'Background, traits, and arc.', order: 2 },
    ],
    revisions: [
      {
        id: 'rev-doc-003-v2',
        document_id: 'doc-003',
        version: 2,
        content: `# MARCUS COLE

## Background
Former detective with the Neon District PD. Left the force after The Blackout. Now works as a private investigator, taking cases the police won't touch.

## Physical Description
- 42 years old
- Weathered face, grey at the temples
- Old-fashioned trench coat (synthetic, rain-resistant)
- Neural interface scar behind left ear (refuses upgrades)

## Personality
- Cynical but fundamentally decent
- Refuses to use memory tech (trauma from The Blackout)
- Drinks too much (bourbon, real, expensive)
- Still believes in truth, even when it hurts

## Arc
Redemption through helping Elena uncover the truth about The Blackout—and his own role in it.

---

# ELENA VANCE

## Background
CEO of MirrorTech, the company that revolutionized memory storage. Self-made billionaire. But her earliest memories are... wrong.

## Physical Description
- 35 years old
- Striking, composed
- Designer suits that cost more than Marcus's yearly rent
- Eyes that calculate every angle

## Personality
- Controlled, precise
- Doesn't trust easily (for good reason)
- Haunted by gaps in her memory
- Desperate enough to hire someone like Marcus

## Arc
Discovery that she's not who she thinks she is—and finding the strength to choose who she wants to be.`,
        word_count: 267,
        created_at: new Date(Date.now() - 1000 * 60 * 60 * 8).toISOString(),
      },
    ],
  },
  {
    id: 'doc-004',
    name: 'Season 1 Outline',
    type: 'outline',
    content: `# MIRROR CITY - SEASON 1 OUTLINE

## Logline
In a world where memories can be bought, sold, and stolen, a haunted PI helps a tech mogul find her true identity—and uncovers a conspiracy that could rewrite history.

## Episode Guide

### Episode 1: The Client
Marcus Cole meets Elena Vance. She hires him to find her "real" memories. We establish the world, the rules, and the central mystery.

### Episode 2: The Blackout
Flashbacks to the night everything changed. Marcus's trauma. The origin of the Mirror Key.

### Episode 3: The Underground
Marcus digs into the black market memory trade. Elena's "fake" memories start bleeding through.

### Episode 4: The Ghost
A figure from Marcus's past appears. Someone who died during The Blackout. Or did they?

### Episode 5: The Truth
Elena discovers who she was before. Marcus discovers what he did during The Blackout.

### Episode 6: The Choice
Season finale. Confrontation with the conspiracy. Elena must choose between her old self and new self. Marcus must face judgment.`,
    version: 4,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 6).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 1).toISOString(),
    word_count: 198,
    outline: [
      { id: 'outline-ep1', title: 'Episode 1', summary: 'The client arrives.', order: 1 },
      { id: 'outline-ep2', title: 'Episode 2', summary: 'Return to the blackout.', order: 2 },
      { id: 'outline-ep3', title: 'Episode 3', summary: 'Underground memory market.', order: 3 },
      { id: 'outline-ep4', title: 'Episode 4', summary: 'Ghosts return.', order: 4 },
      { id: 'outline-ep5', title: 'Episode 5', summary: 'Truth surfaces.', order: 5 },
      { id: 'outline-ep6', title: 'Episode 6', summary: 'The final choice.', order: 6 },
    ],
    revisions: [
      {
        id: 'rev-doc-004-v4',
        document_id: 'doc-004',
        version: 4,
        content: `# MIRROR CITY - SEASON 1 OUTLINE

## Logline
In a world where memories can be bought, sold, and stolen, a haunted PI helps a tech mogul find her true identity—and uncovers a conspiracy that could rewrite history.

## Episode Guide

### Episode 1: The Client
Marcus Cole meets Elena Vance. She hires him to find her "real" memories. We establish the world, the rules, and the central mystery.

### Episode 2: The Blackout
Flashbacks to the night everything changed. Marcus's trauma. The origin of the Mirror Key.

### Episode 3: The Underground
Marcus digs into the black market memory trade. Elena's "fake" memories start bleeding through.

### Episode 4: The Ghost
A figure from Marcus's past appears. Someone who died during The Blackout. Or did they?

### Episode 5: The Truth
Elena discovers who she was before. Marcus discovers what he did during The Blackout.

### Episode 6: The Choice
Season finale. Confrontation with the conspiracy. Elena must choose between her old self and new self. Marcus must face judgment.`,
        word_count: 198,
        created_at: new Date(Date.now() - 1000 * 60 * 60 * 1).toISOString(),
      },
    ],
  },
];

export const sampleProjects: CanonProject[] = [
  {
    id: 'proj-canon-001',
    workspace_id: 'ws-demo-001',
    name: 'Mirror City S1',
    world_id: 'world-canon-proj-canon-001',
    world_version: '1.2.0',
    revision_id: 'rev-local-canon-001',
    output_format: 'screenplay',
    canon_graph: {
      entities: sampleEntities,
      links: sampleLinks,
    },
    voice_profile: sampleVoiceProfile,
    documents: sampleDocuments,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24 * 7).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
  },
  {
    id: 'proj-canon-002',
    workspace_id: 'ws-demo-001',
    name: 'Untitled Novel',
    world_id: 'world-canon-proj-canon-002',
    world_version: '0.1.0',
    revision_id: 'rev-local-canon-002',
    output_format: 'manuscript',
    canon_graph: {
      entities: [],
      links: [],
    },
    voice_profile: null,
    documents: [],
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
    updated_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
  },
];

export const sampleRuns: AgentRun[] = [
  {
    id: 'run-001',
    agent_id: 'canon-draft-v1',
    agent_name: 'Canon Draft Agent',
    status: 'completed',
    prompt: 'Draft a tense confrontation scene between Marcus and Elena in her office',
    toolchain: 'canon-draft',
    started_at: new Date(Date.now() - 1000 * 60 * 15).toISOString(),
    completed_at: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
    output_preview: 'INT. ELENA\'S OFFICE - NIGHT\n\nMarcus storms in, bypassing security...',
    cost_usd: 0.45,
    latency_ms: 180000,
    token_count: 1420,
  },
  {
    id: 'run-002',
    agent_id: 'canon-check-v1',
    agent_name: 'Canon Continuity Checker',
    status: 'completed',
    prompt: 'Check Episode 2 for continuity errors with the character bible',
    toolchain: 'canon-check',
    started_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
    completed_at: new Date(Date.now() - 1000 * 60 * 60 * 2 + 1000 * 45).toISOString(),
    output_preview: 'Found 2 minor continuity notes: Marcus\'s eye color mentioned differently...',
    cost_usd: 0.22,
    latency_ms: 45000,
    token_count: 620,
  },
  {
    id: 'run-003',
    agent_id: 'canon-draft-v1',
    agent_name: 'Canon Draft Agent',
    status: 'running',
    prompt: 'Expand the outline for Episode 3 into a full beat sheet',
    toolchain: 'canon-draft',
    started_at: new Date(Date.now() - 1000 * 60 * 2).toISOString(),
    completed_at: null,
    output_preview: null,
    cost_usd: 0,
  },
];

// Available agents for Canon
export const canonAgents = [
  {
    id: 'canon-draft-v1',
    name: 'Canon Draft Agent',
    description: 'Drafts scenes and chapters from beat sheets or outlines. Maintains continuity with Canon Graph.',
    price_usd: 0.50,
    tasks: ['draft', 'scene', 'dialogue'],
  },
  {
    id: 'canon-check-v1',
    name: 'Canon Continuity Checker',
    description: 'Validates scripts against Canon Graph for continuity errors and inconsistencies.',
    price_usd: 0.25,
    tasks: ['check', 'continuity', 'validate'],
  },
  {
    id: 'canon-rewrite-v1',
    name: 'Canon Rewrite Agent',
    description: 'Performs targeted rewrites: dialogue polish, style matching, tightening.',
    price_usd: 0.35,
    tasks: ['rewrite', 'polish', 'style'],
  },
  {
    id: 'canon-research-v1',
    name: 'Canon Research Agent',
    description: 'Fact-checking, citation generation, world-building research.',
    price_usd: 0.40,
    tasks: ['research', 'facts', 'citations'],
  },
];
