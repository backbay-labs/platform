# Canon v2: The Skeleton Canvas

> **Status:** Draft
> **Date:** 2026-01-16
> **Author:** Claude + Connor

---

## 1. Executive Summary

Canon v2 transforms creative writing from blank-page paralysis to structured creation. Like the printing press democratized reading, Canon democratizes the full architecture of creative writing. The Skeleton Canvas provides bones without prescribing flesh: structure emerges as the writer needs it, AI responds to intensity rather than commands, and everything created becomes remixable raw material for the network. This is what Twitter was meant to be for words--but for writing *anything*, with the power of modern AI as creative infrastructure rather than replacement.

---

## 2. Philosophy: Three Core Principles

### 2.1 Complexity Emerges, Never Imposed

The enemy of creativity is not the blank page--it is the overwhelming interface. Canon v2 presents a skeletal canvas that reveals structure *as you need it*.

**On first load:** Near-empty space. A seed placement area. Ambient hints at edges. No toolbar assault.

**As you write:** Structure crystallizes around your words. Mention a character twice? An entity card emerges at the periphery. Hit 500 words on a scene? The Canon Graph begins to glow, inviting connection. Pause for 10 seconds? A ghost completion offers momentum.

**Never this:** "Please fill out the Character Creation Wizard before beginning your manuscript."

The interface is an exoskeleton that forms to your work, not a cage that constrains it.

### 2.2 Everything is Remixable

Creative work does not emerge from vacuum. Every work builds on fragments, patterns, voices, and structures that came before. Canon makes this *explicit and valuable*:

- **Seeds** can be forked, modified, and shared
- **Fragments** (passages, dialogue, descriptions) are quotable and remixable
- **Works** are forkable with visible lineage
- **Agents** (writing specialists) can be hired, forked, and trained

This is Git for creativity. When you fork someone's noir voice profile and adapt it for sci-fi, the lineage is visible. When they sell their original seed, you benefit from demonstrating its value through your derivative work.

Creativity compounds across the network.

### 2.3 Canon is the Hub

Canon occupies a unique position in the Backbay ecosystem: it is both the gravitational center where creative work lives *and* the text layer flowing through all other apps.

**As gravitational center:** Other apps orbit Canon. Baia generates art from Canon's character descriptions. Musicae scores Canon's scenes. Play brings Canon's dialogue to life.

**As text layer:** Canon flows *through* other apps:
- Write game dialogue in Canon → manifests in Play
- Research notes in Canon → feed Atlas's knowledge graphs
- Character descriptions in Canon → birth sigils in Baia (via `lib/sigil/`)
- Live commentary in Canon → streams through Live
- Scene beats in Canon → trigger score cues in Musicae

Canon is the spine. Everything else is appendage.

---

## 3. The Skeleton Canvas

### 3.1 Aesthetic Direction

**"Techno-gothic Shakespeare's desk"**

Not minimalist sterility. Not feature overload. A *workspace* with character:

- Dark procedural energy (the `bgVoid` and `bgBase` of the theme system)
- Tools at ready but not in the way (quills, not toolbars)
- References within reach (marginalia, not modal dialogs)
- Creative gravity (elements feel like they have *weight*)

The visual language draws from:
- Manuscript illumination (gold accents, ornate hints at edges)
- Technical diagrams (precision where precision matters)
- Alchemical workbenches (transformation as visible process)

### 3.2 First Load Experience

```
┌─────────────────────────────────────────────────────────────────────┐
│                                                                     │
│                                                                     │
│                                                                     │
│                        ┌─────────────────┐                          │
│                        │                 │                          │
│                        │   PLANT A SEED  │                          │
│                        │       ◆         │                          │
│                        │                 │                          │
│                        │  drop / paste   │                          │
│                        │  or start empty │                          │
│                        │                 │                          │
│                        └─────────────────┘                          │
│                                                                     │
│                                                                     │
│     ┈┈┈┈┈                                            ┈┈┈┈┈          │
│    (hints)                                          (hints)         │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

The canvas is not empty--it is *skeletal*. Faint hints at the edges suggest where structure can emerge:
- Left edge: Entity silhouettes (ghosts of the Canon Graph)
- Right edge: Specialist outlines (available AI partners)
- Bottom edge: Mode indicators (Write / Structure / Research)
- Top edge: Seed identity (empty until planted)

### 3.3 Canvas Regions

As work progresses, the canvas reveals its bones:

```
┌─────────────────────────────────────────────────────────────────────┐
│  [Seed Identity]                            [Intensity Indicator]   │
├───────────┬─────────────────────────────────────────────┬───────────┤
│           │                                             │           │
│  ENTITY   │                                             │  AMBIENT  │
│  MARGIN   │              WRITING SURFACE                │  MARGIN   │
│           │                                             │           │
│  ┌─────┐  │  The cursor blinks. Words flow. Structure   │  ┌─────┐  │
│  │Elena│  │  crystallizes around attention.             │  │░░░░░│  │
│  └─────┘  │                                             │  │ AI  │  │
│           │                                             │  │░░░░░│  │
│  ┌─────┐  │                                             │  └─────┘  │
│  │Place│  │                                             │           │
│  └─────┘  │                                             │           │
│           │                                             │           │
├───────────┴─────────────────────────────────────────────┴───────────┤
│  [Write]  [Structure]  [Research]              [Graph] [Agents]     │
└─────────────────────────────────────────────────────────────────────┘
```

**Entity Margin (Left):** Detected entities appear as compact cards. Click to expand. Drag to link. The margin grows as the Canon Graph grows.

**Ambient Margin (Right):** The AI presence. Not a chatbot--a partner that breathes with your writing intensity.

**Writing Surface (Center):** Clean, distraction-free. Typography optimized for flow. Ghost completions appear inline, dismissed with a keystroke.

---

## 4. Seed Architecture

### 4.1 The Onion Model

Seeds are the creative ignition point. Layered like an onion, peelable from surface to core:

```
┌─────────────────────────────────────────────────────────┐
│                                                         │
│   ╔═══════════════════════════════════════════════╗     │
│   ║                     VIBE                      ║     │
│   ║  ┌───────────────────────────────────────┐   ║     │
│   ║  │            STRUCTURE                  │   ║     │
│   ║  │  ┌───────────────────────────────┐   │   ║     │
│   ║  │  │          CONTEXT              │   │   ║     │
│   ║  │  │  ┌───────────────────────┐   │   │   ║     │
│   ║  │  │  │        CORE           │   │   │   ║     │
│   ║  │  │  │                       │   │   │   ║     │
│   ║  │  │  │   "What if memory     │   │   │   ║     │
│   ║  │  │  │    could be bought    │   │   │   ║     │
│   ║  │  │  │    and sold?"         │   │   │   ║     │
│   ║  │  │  │                       │   │   │   ║     │
│   ║  │  │  └───────────────────────┘   │   │   ║     │
│   ║  │  └───────────────────────────────┘   │   ║     │
│   ║  └───────────────────────────────────────┘   ║     │
│   ╚═══════════════════════════════════════════════╝     │
│                                                         │
└─────────────────────────────────────────────────────────┘
```

### 4.2 Seed Layers

#### CORE (Innermost)

The irreducible thesis. The question being explored. The seed idea.

```typescript
interface SeedCore {
  thesis: string;              // "What if memory could be bought and sold?"
  questions: string[];         // Unresolved tensions
  constraints: string[];       // Intentional limits
}
```

**Example:**
```json
{
  "thesis": "In a world where memories can be bought, sold, and stolen, a haunted PI helps a tech mogul find her true identity--and uncovers a conspiracy that could rewrite history.",
  "questions": [
    "If you could replace traumatic memories, would you still be yourself?",
    "Who owns your memories--you, or the technology that stores them?"
  ],
  "constraints": [
    "Near-future (2089), grounded technology",
    "Single POV character",
    "6-episode season arc"
  ]
}
```

#### CONTEXT

Fragments, references, entity relationships. The worldbuilding material.

```typescript
interface SeedContext {
  entities: Entity[];           // Characters, locations, objects, themes
  fragments: Fragment[];        // Inspirational passages, research notes
  references: Reference[];      // External sources, mood boards
  relationships: Relationship[]; // Entity connections
}
```

**Fragments** are quotable, remixable text chunks:
```typescript
interface Fragment {
  id: string;
  type: 'quote' | 'note' | 'inspiration' | 'research';
  content: string;
  source: string | null;
  tags: string[];
}
```

#### STRUCTURE

Document architecture. Section scaffolding. Format expectations.

```typescript
interface SeedStructure {
  format: OutputFormat;         // 'screenplay' | 'manuscript' | etc.
  outline: OutlineNode[];       // Hierarchical beat sheet
  sections: SectionDef[];       // Document structure
  pacing: PacingProfile;        // Rhythm expectations
}

interface OutlineNode {
  id: string;
  label: string;               // "Act 1: The Setup"
  beats: string[];             // Individual beats
  children: OutlineNode[];     // Nested structure
  targetWordCount?: number;
}
```

#### VIBE (Outermost)

Color, typography, ambient mood. The aesthetic envelope.

```typescript
interface SeedVibe {
  palette: {
    primary: string;           // "#d4a84b" (gold)
    secondary: string;         // "#4a6fa5" (steel)
    accent: string;            // "#dc143c" (crimson)
    mood: 'dark' | 'light' | 'sepia' | 'custom';
  };
  typography: {
    display: string;           // "Cinzel"
    body: string;              // "Rajdhani"
    mono: string;              // "JetBrains Mono"
  };
  ambient: {
    sound?: string;            // Background ambience preset
    animation?: string;        // Subtle motion preset
    density: 'sparse' | 'balanced' | 'dense';
  };
}
```

### 4.3 Seed Sources

Seeds can arrive from multiple vectors:

| Source | Description |
|--------|-------------|
| **Custom Creation** | Build from scratch in Canon's seed editor |
| **Imported Sigil** | Drop a BAIA sigil to birth textual meaning from visual form |
| **Marketplace** | Browse and acquire proven seeds from other creators |
| **Fork** | Branch from an existing work, inheriting its lineage |
| **AI Generation** | Describe what you want, AI synthesizes a seed |
| **Import** | Ingest from external formats (Final Draft, Fountain, etc.) |

### 4.4 Seed Data Model

```typescript
interface Seed {
  id: string;
  name: string;

  // Layers
  core: SeedCore;
  context: SeedContext;
  structure: SeedStructure;
  vibe: SeedVibe;

  // Provenance
  creator_id: string;
  created_at: string;
  forked_from?: string;        // Parent seed ID
  lineage: string[];           // Full ancestry

  // Marketplace
  public: boolean;
  forkable: boolean;
  price?: Price;
  license: License;

  // Stats
  fork_count: number;
  works_count: number;         // Works spawned from this seed
}
```

---

## 5. Intensity-Based UI

### 5.1 The Concept

The canvas is not static. It *breathes* with writing intensity. Instead of the writer commanding tools, tools respond to the writer's behavior.

### 5.2 Intensity Levels

```
┌─────────────────────────────────────────────────────────────────────┐
│                                                                     │
│  INTENSITY          BEHAVIOR            RESPONSE                    │
│  ─────────────────────────────────────────────────────────────────  │
│                                                                     │
│  ░░░░░░░░░░        Scanning            Peripheral emergence        │
│  Light touch       Browsing            Subtle hints at edges       │
│  (mention once)    Orienting           Entity ghosts appear        │
│                                                                     │
│  ▒▒▒▒▒▒▒▒▒▒        Developing          Inline intelligence         │
│  Sustained         Building            Ghost completions appear    │
│  attention         Exploring           Context cards slide in      │
│  (100-500 words)                                                   │
│                                                                     │
│  ▓▓▓▓▓▓▓▓▓▓        Deep work           Gravitational pull          │
│  Heavy focus       In flow             Entity promotion to margin  │
│  (500+ words)      Committed           Dedicated tools emerge      │
│                                                                     │
│  ████████▓░        Stuck/blocked       Conversational layer        │
│  Questioning       Deleting            AI partner leans in         │
│  (pause + delete)  Hesitating          Offers dialogue             │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 5.3 Intensity Detection

```typescript
interface IntensitySignals {
  wordCount: number;            // Total document words
  sessionWordCount: number;     // Words written this session
  timeSinceLastKeystroke: number; // ms since last input
  deletionRate: number;         // Deletions per minute (rolling)
  cursorVelocity: number;       // Characters per second (rolling avg)
  entityMentions: Map<string, number>; // Entity name → mention count
}

interface IntensityState {
  level: 'light' | 'sustained' | 'heavy' | 'stuck';
  signals: IntensitySignals;
}

function computeIntensity(signals: IntensitySignals): IntensityState {
  const { timeSinceLastKeystroke, deletionRate, sessionWordCount, cursorVelocity } = signals;

  // Stuck detection: long pause (>10s) AND high deletion rate (>5/min)
  // Indicates user is struggling, not just reading
  if (timeSinceLastKeystroke > 10000 && deletionRate > 5) {
    return { level: 'stuck', signals };
  }

  // Heavy focus: deep in flow, 500+ words, actively typing
  if (sessionWordCount > 500 && cursorVelocity > 0.5) {
    return { level: 'heavy', signals };
  }

  // Sustained: actively writing, building momentum
  if (sessionWordCount > 100 && timeSinceLastKeystroke < 3000) {
    return { level: 'sustained', signals };
  }

  // Light: browsing, orienting, or just starting
  return { level: 'light', signals };
}
```

### 5.4 UI Responses by Intensity

#### Light Touch (Peripheral Emergence)

- Entity ghosts fade in at left margin when names appear
- Structure hints pulse subtly at document edges
- AI margin shows "breathing" idle animation
- No popups, no interruptions

#### Sustained Attention (Inline Intelligence)

- Ghost completions appear after sentence endings
- Entity cards solidify when referenced 3+ times
- "You mentioned Elena's past twice--add to her backstory?" appears inline
- Context panel can be summoned with keyboard shortcut

#### Heavy Focus (Gravitational Pull)

- Entity margin expands with dedicated cards
- Mini Canon Graph appears showing local relationships
- Word count and pacing indicators emerge in footer
- "This scene is running long--want to mark a beat break?"

#### Stuck/Questioning (Conversational Layer)

- AI partner "leans in"--ambient margin expands
- Soft prompt appears: "Stuck? Want to talk through this scene?"
- If engaged, conversational mode activates (but never automatic)
- Offers: brainstorm, reframe, skip ahead, research assist

### 5.5 Intensity Visual Treatment

```css
/* Light touch - minimal presence */
.canon-canvas[data-intensity="light"] {
  --margin-opacity: 0.3;
  --ghost-opacity: 0.1;
  --ai-presence: dormant;
}

/* Sustained - engaged but not intrusive */
.canon-canvas[data-intensity="sustained"] {
  --margin-opacity: 0.6;
  --ghost-opacity: 0.4;
  --ai-presence: attentive;
}

/* Heavy focus - full tool access */
.canon-canvas[data-intensity="heavy"] {
  --margin-opacity: 0.9;
  --ghost-opacity: 0.6;
  --ai-presence: active;
}

/* Stuck - AI offers support */
.canon-canvas[data-intensity="stuck"] {
  --margin-opacity: 1.0;
  --ghost-opacity: 0.0;  /* No completions when stuck */
  --ai-presence: leaning-in;
}
```

---

## 6. AI Model: Two Tiers

### 6.1 Ambient Baseline

Always present. Shapeshifts with intensity. Knows your voice, project, patterns. Free tier.

```typescript
interface AmbientBaseline {
  // Capabilities
  ghostCompletions: boolean;      // Inline suggestions
  entityDetection: boolean;       // Auto-extract characters/places
  continuityAlerts: boolean;      // "You said Elena had blue eyes in Ch1"
  voiceMatching: boolean;         // Learns and maintains your voice
  structureHints: boolean;        // Pacing, beat suggestions

  // Context
  projectContext: ProjectContext; // Full project awareness
  voiceProfile: VoiceProfile;     // Learned writing patterns
  sessionHistory: SessionHistory; // Recent conversation

  // Limits
  maxTokensPerRequest: 4000;
  rateLimit: '60/minute';
}
```

**What Ambient Baseline does NOT do:**
- Full drafts (use Emergent Specialist)
- Research with citations (use Research Specialist)
- Format conversion (use Export Specialist)
- Cross-project analysis (use Continuity Specialist)

### 6.2 Emergent Specialists (Marketplace)

Deep expertise. Community-created. Hireable. May cost tokens.

```typescript
interface EmergentSpecialist {
  id: string;
  name: string;
  creator_id: string;

  // Specialization
  domain: SpecialistDomain;
  capabilities: string[];

  // Quality signals
  reputation: number;            // 0-100
  hireCount: number;
  successRate: number;

  // Pricing
  priceModel: 'per_run' | 'per_token' | 'subscription';
  priceUsd: number;

  // Provenance
  baseModel: string;             // "claude-opus" | "gpt-5" | etc.
  finetuning: string | null;     // Custom training data hash
  forkedFrom: string | null;     // Parent specialist
}

type SpecialistDomain =
  | 'screenplay_format'     // Industry-standard formatting
  | 'dialogue_polish'       // Natural conversation
  | 'academic_writing'      // Citations, rigor
  | 'genre_noir'            // Hardboiled voice
  | 'genre_romance'         // Emotional beats
  | 'genre_scifi'           // Worldbuilding consistency
  | 'legal_writing'         // Contract language
  | 'technical_writing'     // Documentation
  | 'latex_typesetting'     // Mathematical formatting
  | 'continuity_checker'    // Cross-document consistency
  | 'research_assistant'    // Web search + synthesis
  | 'translation';          // Multi-language
```

### 6.3 Hiring Flow

```
┌─────────────────────────────────────────────────────────────────────┐
│                                                                     │
│  1. DISCOVER                                                        │
│     ├── Browse marketplace by domain                                │
│     ├── See specialists used in similar seeds                       │
│     └── Recommendations based on your project                       │
│                                                                     │
│  2. EVALUATE                                                        │
│     ├── View reputation, success rate, sample outputs               │
│     ├── See pricing and access scope                                │
│     └── Check lineage and creator                                   │
│                                                                     │
│  3. HIRE                                                            │
│     ├── Select access scope (artifact/project/workspace)            │
│     ├── Set budget cap                                              │
│     └── Confirm with explicit "Run Now" action                      │
│                                                                     │
│  4. RECEIVE                                                         │
│     ├── Results appear as SUGGESTIONS (not auto-applied)            │
│     ├── Review diffs before accepting                               │
│     └── Full receipt generated with cost tracking                   │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 6.4 Specialist Panel UI

```
┌─────────────────────────────────────────────────────────────────────┐
│  HIRE A SPECIALIST                                         [Close]  │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │ Q  Search specialists...                                    │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
│  RECOMMENDED FOR YOUR PROJECT                                       │
│  ────────────────────────────────────────────────────────────────   │
│                                                                     │
│  ┌───────────────────────────────────────────────────────────────┐ │
│  │ ◆ Noir Voice Master                                   $0.35  │ │
│  │   Hardboiled dialogue, period-accurate slang                  │ │
│  │   ★★★★☆ (4.7)  ·  1,247 hires  ·  94% success               │ │
│  │                                                    [Hire →]  │ │
│  └───────────────────────────────────────────────────────────────┘ │
│                                                                     │
│  ┌───────────────────────────────────────────────────────────────┐ │
│  │ ◆ Continuity Sentinel                                 $0.25  │ │
│  │   Cross-document consistency checking                         │ │
│  │   ★★★★★ (4.9)  ·  3,891 hires  ·  98% success               │ │
│  │                                                    [Hire →]  │ │
│  └───────────────────────────────────────────────────────────────┘ │
│                                                                     │
│  RECENT RUNS                                                        │
│  ────────────────────────────────────────────────────────────────   │
│  ✓ Noir Voice Master - "Scene 3 polish" - $0.35 - 3m ago           │
│  ✓ Continuity Sentinel - "Full check" - $0.22 - 1h ago             │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 7. Creative Commons: Sharing & Lineage

### 7.1 What Can Be Shared

| Asset Type | Shareable | Forkable | Sellable |
|------------|-----------|----------|----------|
| Seeds | Yes | Yes (with attribution) | Yes |
| Fragments | Yes | Yes (quotable) | Within works |
| Works | Yes | Yes (visible lineage) | Yes |
| Agents | Yes | Yes (training preserved) | Yes |
| Voice Profiles | Yes | Yes | Yes |
| Structure Templates | Yes | Yes | Yes |

### 7.2 Lineage Tracking

Every forkable asset carries its ancestry:

```typescript
interface Lineage {
  current: {
    id: string;
    creator: string;
    created_at: string;
  };
  parent: Lineage | null;      // Immediate ancestor
  ancestors: string[];         // Full chain of IDs
  forks: number;               // How many derivatives

  // Attribution chain
  contributors: {
    user_id: string;
    contribution: string;      // "original" | "fork" | "modification"
    royalty_bps: number;       // Basis points of resale
  }[];
}
```

### 7.3 Fork Flow

```
┌─────────────────────────────────────────────────────────────────────┐
│                                                                     │
│  ORIGINAL SEED: "Mirror City: Noir Cyberpunk Bible"                │
│  Creator: @screenwriter_x                                           │
│  License: CC-BY (attribution required, forks allowed)               │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │                                                             │   │
│  │  "What if memory could be bought and sold?"                 │   │
│  │                                                             │   │
│  │  Includes: 6 character templates, 4 location sketches,      │   │
│  │  noir voice profile, 6-episode structure, cyberpunk vibe    │   │
│  │                                                             │   │
│  │  Price: $12.00           [Preview]  [Fork →]  [Buy →]       │   │
│  │                                                             │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
│  FORK OPTIONS                                                       │
│  ────────────────────────────────────────────────────────────────   │
│                                                                     │
│  ○ Full Fork (includes all layers)                                 │
│  ○ Structure Only (outline + format, no context)                   │
│  ○ Vibe Only (aesthetic settings, no content)                      │
│                                                                     │
│  Your fork will show:                                               │
│  "Forked from Mirror City by @screenwriter_x"                      │
│                                                                     │
│  If you sell a derivative work:                                     │
│  @screenwriter_x receives 5% royalty (per license)                 │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 7.4 Attribution Display

Works derived from shared seeds display their lineage:

```
┌─────────────────────────────────────────────────────────────────────┐
│                                                                     │
│  "CHROME MEMORIES" by @newwriter                                    │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │  LINEAGE                                                    │   │
│  │  ────────                                                   │   │
│  │                                                             │   │
│  │  └─ Mirror City by @screenwriter_x (original seed)          │   │
│  │     └─ Chrome Dreams by @adapter_y (structural fork)        │   │
│  │        └─ Chrome Memories by @newwriter (this work)         │   │
│  │                                                             │   │
│  │  CONTRIBUTORS                                               │   │
│  │  ────────────                                               │   │
│  │  @screenwriter_x · Original seed · 5% royalty               │   │
│  │  @adapter_y · Structure adaptation · 2% royalty             │   │
│  │  @newwriter · Final work · 93% royalty                      │   │
│  │                                                             │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 8. Hub Integration

### 8.1 Canon as Gravitational Center

Other Backbay apps orbit Canon, drawing from its creative mass:

```
                         ┌────────────┐
                         │   Atlas    │
                         │ (Research) │
                         └──────┬─────┘
                                │
                                │ feeds
                                ▼
┌────────────┐           ┌────────────┐           ┌────────────┐
│    Baia    │◄──────────│   CANON    │──────────►│  Musicae   │
│(Sigils/Art)│ describes │  (Writing) │ scores    │  (Music)   │
└────────────┘           └─────┬──────┘           └────────────┘
                               │
                         ┌─────┴──────┐
                         │            │
                         ▼            ▼
                   ┌──────────┐ ┌──────────┐
                   │   Play   │ │   Live   │
                   │ (Games)  │ │(Streams) │
                   └──────────┘ └──────────┘
```

### 8.2 Cross-App Flows

| Flow | From | To | Artifact |
|------|------|-----|----------|
| Character Art | Canon character description | Baia | Character portrait request |
| Sigil Birth | Canon entity essence | Baia (`lib/sigil/`) | Generative sigil |
| Scene Score | Canon scene beat | Musicae | Mood cue generation |
| Game Dialogue | Canon script | Play | Interactive dialogue tree |
| Research Feed | Atlas knowledge graph | Canon | Reference fragments |
| Live Commentary | Canon draft | Live | Stream overlay text |
| World Building | Canon location bible | Play | Environment specs |

### 8.3 "Send To" Actions

```typescript
interface SendToAction {
  source: {
    app: 'canon';
    artifactType: 'character' | 'scene' | 'fragment' | 'document';
    artifactId: string;
  };
  target: {
    app: 'baia' | 'musicae' | 'play' | 'atlas' | 'live';
    action: string;              // 'generate_portrait' | 'compose_cue' | etc.
  };
  context: {
    seedId: string;              // Preserve creative context
    vibeSettings: SeedVibe;      // Transfer aesthetic
  };
}
```

### 8.4 Integration Panel

```
┌─────────────────────────────────────────────────────────────────────┐
│  SEND TO...                                                [Close]  │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  SELECTED: "Elena Vance" (Character)                                │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │ ◈ Baia                                                      │   │
│  │   Generate character portrait from description              │   │
│  │                                                  [Send →]   │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │ ◈ Baia                                                      │   │
│  │   Create sigil from character essence (lib/sigil/)          │   │
│  │                                                  [Send →]   │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │ ♫ Musicae                                                   │   │
│  │   Generate character theme from profile                     │   │
│  │                                                  [Send →]   │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │ ▶ Play                                                      │   │
│  │   Create NPC from character bible                           │   │
│  │                                                  [Send →]   │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 9. Technical Considerations

### 9.1 Data Models

#### Seed (Full Schema)

```typescript
interface Seed {
  id: string;
  workspace_id: string;
  name: string;

  // Onion layers
  core: SeedCore;
  context: SeedContext;
  structure: SeedStructure;
  vibe: SeedVibe;

  // Provenance
  creator_id: string;
  forked_from: string | null;
  lineage: LineageChain;

  // Marketplace
  visibility: 'private' | 'unlisted' | 'public';
  license: License;
  price: Price | null;

  // Stats
  fork_count: number;
  star_count: number;

  // Timestamps
  created_at: string;
  updated_at: string;
}
```

#### Document (Extended from v1)

```typescript
interface Document {
  id: string;
  seed_id: string;
  name: string;

  // Content
  type: DocumentType;
  content: string;

  // Versioning
  version: number;
  parent_version: number | null;

  // Metrics
  word_count: number;
  estimated_read_time: number;

  // Entity extraction (cached)
  detected_entities: EntityMention[];

  // Intensity tracking
  last_intensity: IntensityState;

  // Timestamps
  created_at: string;
  updated_at: string;
  last_edited_at: string;
}

type DocumentType =
  | 'script'
  | 'scene'
  | 'outline'
  | 'beat_sheet'
  | 'character_bible'
  | 'world_bible'
  | 'research'
  | 'fragment';
```

#### Canon Graph (Enhanced)

```typescript
interface CanonGraph {
  entities: Entity[];
  links: Link[];

  // New in v2
  clusters: EntityCluster[];     // Groupings (characters, locations, etc.)
  timeline: TimelineEvent[];     // Chronological ordering
  contradictions: Contradiction[]; // Detected inconsistencies
}

interface Entity {
  id: string;
  type: EntityType;
  name: string;
  aliases: string[];             // Alternative names/spellings
  description: string;

  // Attributes (type-specific)
  attributes: Record<string, unknown>;

  // Appearance tracking
  mentions: EntityMention[];
  first_appearance: string | null;

  // Visual (from BAIA integration)
  portrait_uri: string | null;
  sigil_uri: string | null;
}

interface EntityMention {
  document_id: string;
  position: { start: number; end: number };
  context: string;               // Surrounding text
  timestamp: string;
}
```

### 9.2 State Management

```typescript
interface CanonState {
  // Project
  currentSeed: Seed | null;
  documents: Document[];
  activeDocumentId: string | null;

  // Canon Graph
  canonGraph: CanonGraph;
  selectedEntityId: string | null;
  graphViewport: { x: number; y: number; zoom: number };

  // Editor
  editorContent: string;
  cursorPosition: number;
  selection: { start: number; end: number } | null;

  // Intensity
  intensity: IntensityState;
  intensityHistory: IntensityState[];

  // AI
  ghostCompletion: string | null;
  pendingSuggestions: Suggestion[];
  activeRun: AgentRun | null;

  // UI
  view: 'canvas' | 'split' | 'graph' | 'research';
  panelStates: {
    entityMargin: 'collapsed' | 'compact' | 'expanded';
    aiMargin: 'collapsed' | 'attentive' | 'active';
    specialist: boolean;
  };

  // Persistence
  isDirty: boolean;
  lastSaved: string | null;
}
```

### 9.3 Key Components

```
src/components/apps/Canon/
├── Canon.tsx                    # Main container
├── SkeletonCanvas.tsx           # The writing surface
├── SeedPanel.tsx                # Seed viewer/editor
├── SeedOnion.tsx                # Layered seed visualization
├── EntityMargin.tsx             # Left margin entity cards
├── AmbientMargin.tsx            # Right margin AI presence
├── GhostCompletion.tsx          # Inline AI suggestions
├── CanonGraph.tsx               # Entity relationship viz (enhanced)
├── IntensityIndicator.tsx       # Current intensity display
├── SpecialistPanel.tsx          # AI hiring interface
├── LineageDisplay.tsx           # Fork/attribution chain
├── SendToPanel.tsx              # Cross-app integration
│
├── hooks/
│   ├── useIntensity.ts          # Intensity detection
│   ├── useEntityDetection.ts    # Auto-extract entities
│   ├── useGhostCompletion.ts    # Inline AI suggestions
│   ├── useAmbientBaseline.ts    # Free tier AI
│   └── useSeedLayers.ts         # Onion navigation
│
├── types.ts                     # Type definitions
└── stubData.ts                  # Development data
```

### 9.4 Performance Considerations

**Intensity tracking:** Debounced to 100ms, uses passive event listeners.

**Entity detection:** Runs on idle (requestIdleCallback), caches results per document version.

**Ghost completions:** Streamed, cancelled on keystroke, max latency 500ms before hide.

**Canon Graph:** Virtual rendering for large graphs (500+ entities), WebGL optional.

---

## 10. Migration Path: v1 to v2

### 10.1 Compatibility

Canon v1 data is fully compatible with v2:

| v1 Feature | v2 Mapping |
|------------|------------|
| `CanonProject` | Becomes `Seed` with auto-generated layers |
| `Document` | Direct migration, adds intensity tracking |
| `CanonGraph` | Enhanced with clusters, timeline, contradictions |
| `VoiceProfile` | Split: `tone` → `Seed.vibe.ambient`, `vocabulary_level` + `sentence_style` → `Seed.structure.pacing`, `examples` → `Seed.context.fragments` |
| `AgentRun` | Compatible, adds lineage tracking |

### 10.1.1 VoiceProfile Migration Detail

The v1 `VoiceProfile` had these fields:
- `tone: string` → Maps to `Seed.vibe.ambient.mood` (expanded to atmospheric settings)
- `vocabulary_level: 'simple' | 'standard' | 'sophisticated'` → Maps to `Seed.structure.pacing.complexity`
- `sentence_style: 'short' | 'varied' | 'complex'` → Maps to `Seed.structure.pacing.rhythm`
- `examples: string[]` → Become `Fragment` objects in `Seed.context.fragments` with type `'inspiration'`

The ambient AI baseline learns voice from these fragments during active use, making the explicit VoiceProfile less critical in v2.

### 10.1.2 Sigil Integration

Seeds can be birthed from Baia sigils via the existing `lib/sigil/` system:

```typescript
// Sigil → Seed flow
interface SigilSeedBridge {
  sigilId: string;               // From Baia
  extractedVibe: SeedVibe;       // Colors, mood from sigil visual
  extractedCore: Partial<SeedCore>; // Intent extracted via AI
  suggestedStructure?: OutputFormat; // AI-suggested format based on intent
}

async function sigilToSeed(sigil: Sigil): Promise<Seed> {
  // Uses lib/sigil/types.ts Sigil interface
  const vibe = extractVibeFromSigil(sigil);      // Color palette, visual mood
  const intent = await extractIntentFromSigil(sigil); // AI analysis of intent

  return createSeed({
    core: { thesis: intent.thesis, questions: [], constraints: [] },
    context: { entities: [], fragments: [], references: [], relationships: [] },
    structure: { format: intent.suggestedFormat, outline: [], sections: [], pacing: 'balanced' },
    vibe,
    forked_from: `sigil:${sigil.id}`,
  });
}
```

### 10.2 Migration Script

```typescript
async function migrateCanonV1toV2(project: CanonProjectV1): Promise<Seed> {
  return {
    id: project.id,
    workspace_id: project.workspace_id,
    name: project.name,

    // Auto-generate seed layers from v1 data
    core: {
      thesis: extractThesisFromDocuments(project.documents),
      questions: [],
      constraints: [project.output_format],
    },
    context: {
      entities: project.canon_graph.entities,
      fragments: extractFragmentsFromDocuments(project.documents),
      references: [],
      relationships: project.canon_graph.links,
    },
    structure: {
      format: project.output_format,
      outline: generateOutlineFromDocuments(project.documents),
      sections: [],
      pacing: 'balanced',
    },
    vibe: {
      palette: theme.colors,  // Inherit from current theme
      typography: theme.fonts,
      ambient: { density: 'balanced' },
    },

    // Provenance
    creator_id: getCurrentUserId(),
    forked_from: null,
    lineage: { current: { id: project.id, creator: getCurrentUserId(), created_at: project.created_at }, parent: null, ancestors: [], forks: 0, contributors: [] },

    // Default settings
    visibility: 'private',
    license: { type: 'all_rights_reserved' },
    price: null,

    fork_count: 0,
    star_count: 0,
    created_at: project.created_at,
    updated_at: project.updated_at,
  };
}
```

### 10.3 Phased Rollout

#### Phase 1: Foundation (Skeleton Canvas)
- [ ] Implement intensity detection system
- [ ] Build skeletal canvas with emergence behavior
- [ ] Migrate existing documents to new editor
- [ ] Entity margin with basic cards

#### Phase 2: Seed System
- [ ] Seed data model and storage
- [ ] Seed editor (onion layer UI)
- [ ] Import/export seeds
- [ ] Basic marketplace browse

#### Phase 3: AI Layer
- [ ] Ambient baseline integration
- [ ] Ghost completion system
- [ ] Specialist panel and hiring flow
- [ ] Run receipts and cost tracking

#### Phase 4: Commons
- [ ] Fork/lineage system
- [ ] Attribution display
- [ ] Marketplace selling
- [ ] Royalty chain

#### Phase 5: Hub Integration
- [ ] Send-to actions
- [ ] Cross-app artifact flow
- [ ] Baia portrait generation
- [ ] Musicae score integration

---

## 11. Open Questions

### Unresolved Design Decisions

1. **Ghost completion trigger:** Should completions appear after every sentence, or only after pauses? What's the minimum pause duration?

2. **Intensity reset:** When does intensity reset to "light"? On document switch? After idle timeout? Never (session-persistent)?

3. **Entity merge UX:** How do users merge duplicate entities (e.g., "Elena" and "Ms. Vance" are the same character)?

4. **Seed pricing:** Flat price or tiered (vibe only, structure, full)? Should forking be free with attribution?

5. **Voice profile learning:** How much writing is needed before the ambient baseline "learns" voice? Is it explicit opt-in?

6. **Offline support:** How much of Canon works without network? Seed creation? Ghost completions (obviously not)?

7. **Collaboration:** Real-time co-editing like Google Docs? Or async with merge? How does intensity work with multiple cursors?

8. **Export formats:** Priority order for non-native exports (Final Draft, Fountain, DOCX, PDF)?

9. **Contradiction resolution:** When continuity checker finds contradictions, who decides which version is "canon"? User, or can AI suggest?

10. **Hub bidirectionality:** When BAIA generates a portrait from a Canon character, does the portrait automatically link back? What about edits?

---

## Appendix A: Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Cmd/Ctrl + S` | Save document |
| `Cmd/Ctrl + K` | Open command palette |
| `Cmd/Ctrl + G` | Toggle Canon Graph |
| `Cmd/Ctrl + E` | Toggle entity margin |
| `Cmd/Ctrl + I` | Toggle AI margin |
| `Tab` | Accept ghost completion |
| `Esc` | Dismiss ghost completion |
| `Cmd/Ctrl + .` | Open "Send to..." |
| `Cmd/Ctrl + Shift + H` | Open specialist panel |
| `Cmd/Ctrl + /` | Focus AI chat (when stuck) |

---

## Appendix B: CSS Variables

```css
:root {
  /* Intensity-driven */
  --canon-margin-opacity: 0.3;
  --canon-ghost-opacity: 0.1;
  --canon-ai-presence: dormant;

  /* Skeleton canvas */
  --canon-hint-color: var(--color-text-muted);
  --canon-skeleton-opacity: 0.1;
  --canon-entity-glow: var(--color-gold-glow);

  /* Seed vibe (overridden per-seed) */
  --canon-vibe-primary: var(--color-gold);
  --canon-vibe-secondary: var(--color-steel);
  --canon-vibe-accent: var(--color-crimson);

  /* Animation */
  --canon-emergence-duration: 300ms;
  --canon-ghost-fade-duration: 150ms;
  --canon-intensity-transition: 500ms;
}
```

---

## Appendix C: Telemetry Events

```typescript
type CanonTelemetryEvent =
  | { type: 'seed_planted'; seed_id: string; source: 'custom' | 'fork' | 'marketplace' | 'import' }
  | { type: 'document_created'; document_id: string; document_type: DocumentType }
  | { type: 'intensity_changed'; from: IntensityLevel; to: IntensityLevel; trigger: string }
  | { type: 'ghost_accepted'; completion_length: number; latency_ms: number }
  | { type: 'ghost_dismissed'; reason: 'keystroke' | 'escape' | 'timeout' }
  | { type: 'entity_detected'; entity_id: string; auto: boolean }
  | { type: 'specialist_hired'; specialist_id: string; cost_usd: number }
  | { type: 'run_completed'; run_id: string; status: 'accepted' | 'rejected' }
  | { type: 'seed_forked'; original_id: string; fork_id: string }
  | { type: 'sent_to_app'; target_app: string; artifact_type: string };
```

---

*End of design document.*
