## Backbay OS Phase 1 Spec: **INTERCEPTS** (Soft-Puzzle ARG Feed)

**Document ID:** SPEC-BBI-INTERCEPTS-P1
**Status:** Ready for implementation
**Scope:** Replace “Pinned Apps” section in Start Menu with a living ARG feed + light progression + small unlocks.
**Non-Goals:** Hardcore cryptography, external websites, mandatory puzzles, frustrating gates, anything that blocks core navigation.

---

# 1) Concept

**INTERCEPTS** is a rotating feed of “drops” (short, grounded leak fragments) that makes the OS feel alive. Most drops are pure atmosphere. Some drops contain subtle hooks that can be solved for small, satisfying rewards.

Key design principle:
**The system never begs you to play. It simply leaks.**

---

# 2) User Experience Goals

### Primary

* The Start Menu feels like a **living surface**, not a launcher.
* Drops generate **curiosity without cringe**.
* Discovery feels **optional**, never obstructive.

### Secondary

* Provide a gentle **progression loop** (clearance, unlocks, hidden commands) that deepens the OS fantasy.
* Encourage use of Terminal / Baia / Dossiers without making it feel like a game tutorial.

### Success metrics (qualitative)

* A user screenshots a drop and sends it to a friend.
* A user notices something changed (“wait why is the wallpaper different?”).
* A user tries Terminal commands unprompted.

---

# 3) Start Menu UI Replacement

## 3.1 Panel Placement

Replace the current **Pinned** area with a new panel:

**Title:** `INTERCEPTS`
Optional tiny subtitle (mono, dim): `unlisted broadcast` / `field relay` / `internal capture`

## 3.2 Panel Layout

Single “active intercept” at a time, plus a small row of “recent” indicators.

**Structure**

* Header row: `INTERCEPTS` + tiny “LIVE” dot (steel, very subtle)
* Main text (the drop): one or two lines max
* Metadata row (mono): source-ish + time + tag
* Interaction hint (only if hook): `open` / `decode` / `trace` (dim, appears on hover)

**Typography**

* Drop text: Rajdhani (or Cinzel if you want gravitas), uppercase optional but not required
* Metadata: JetBrains Mono, 10–11px, letter-spaced

**Visual style**

* Border: subtle
* Background: translucent `--bg-surface` w/ blur
* No “card” clutter; should feel engraved into the menu.

## 3.3 Interaction States

* Default: shows current drop
* Hover panel: reveals hint line if the drop has a hook
* Click:

  * If vibe-only: opens **Brief** window (tiny transcript / expanded 5–12 lines)
  * If hook: opens the relevant “next step” (Brief / Terminal prefill / Baia seed / Dossier)

**No nagging.** No “NEW!” badges beyond a soft dot.

---

# 4) Intercepts Content System

## 4.1 Drop Types

Each intercept is one of:

### A) VIBE (≈70%)

Atmosphere only. No action required. Click opens a short Brief.

Examples:

* “THE CAMERAS WERE OFF FOR 9 MINUTES.”
* “THE CONTRACT HAS A SECOND PAGE.”

### B) HOOK (≈30%)

Contains a subtle action path, one of:

**Hook subtypes**

1. **REVEAL**: click reveals a redacted line / hidden second sentence
2. **TERMINAL HINT**: suggests a command (without telling you it’s a command)
3. **UNLOCK TRIGGER**: solving causes a UI change (icon glow, wallpaper scan, clearance tick, etc.)
4. **BAIA SEED**: provides a number/phrase that becomes a seed (optional)
5. **DOSSIER KEY**: hints at a project dossier section or an internal page anchor

> Hooks must be discoverable without frustration. No guessing for hours.

---

# 5) Rewards & Progression

## 5.1 Clearance Levels

Start: **CLEARANCE LEVEL III** (as you already have)

**Phase 1 max:** Level IV (one step)
Keep it tight so it feels real and achievable.

### Awarding clearance

Clearance increments only when a user completes **N solves** (recommend N = 3) to avoid spam.

* Solves are from HOOK drops only.
* VIBE drops never affect clearance.

### Visual payoff

When clearance increases:

* Operator header updates: `CLEARANCE LEVEL IV`
* Tiny moment: subtle gold flare / “lock click” micro animation
* Add one new capability unlock (below)

## 5.2 Unlock Types (Phase 1)

Implement 2–3 unlocks total (small but meaningful):

1. **New Terminal Command** (best payoff)

   * Example commands:

     * `intercepts` → lists last 10 drops
     * `trace <id>` → opens the related Brief
     * `unlock` → shows unlocked items
2. **Hidden App Icon Appears**

   * A new icon becomes visible in All Apps or Desktop after clearance IV
   * Example app: `BRIEFCASE` / `INDEX` / `REDACTED`
3. **Wallpaper Blueprint Layer Increases**

   * The etched cathedral blueprint becomes slightly more legible
   * Or scanline frequency changes subtly
4. **Icon Glow Style Upgrade**

   * Focus underline becomes more “ritual” (slower, more deliberate)

**Important:** Rewards must be felt immediately—something visibly changes.

---

# 6) Gameplay Loop (User Flow)

### The loop

1. User opens Start Menu → sees **INTERCEPTS**
2. Most times: reads a vibe line, clicks once, sees a short Brief
3. Occasionally: notices a hook hint (hover shows `open` / `trace`)
4. Solves the hook by:

   * clicking reveal
   * typing a hinted Terminal command
   * opening a newly unlocked fragment
5. Receives a small payoff (visual change or command unlock)
6. After 3 solves → clearance bump

### Guardrails

* Never block normal navigation to apps.
* Solves should take **5–30 seconds**, not minutes.
* If user never interacts: system still feels alive (drops still rotate).

---

# 7) Content Spec (Data Model)

Store intercepts as JSON in `src/content/intercepts/intercepts.json` (or TS module).

### TypeScript schema (Phase 1)

```ts
export type InterceptType = 'vibe' | 'hook';

export type HookKind =
  | 'reveal'
  | 'terminal_hint'
  | 'unlock_trigger'
  | 'baia_seed'
  | 'dossier_key';

export interface Intercept {
  id: string;                 // e.g. "INT-0017"
  type: InterceptType;        // 'vibe' | 'hook'
  headline: string;           // main visible line
  subline?: string;           // optional second line
  meta?: {
    channel?: string;         // e.g. "unlisted broadcast"
    confidence?: number;      // 0..1 (optional)
  };
  tag?: 'NOTE' | 'UPDATE' | 'ALERT'; // minimal tags
  hook?: {
    kind: HookKind;
    hint?: string;            // appears on hover, e.g. "trace INT-0017"
    payload?: any;            // depends on kind
    rewardKey?: string;       // maps to rewards system
  };
  weight?: number;            // for selection frequency
}
```

### Hook payload examples

* `reveal`: `{ revealText: string }`
* `terminal_hint`: `{ command: string, prefill?: string }`
* `unlock_trigger`: `{ unlockKey: 'CLEARANCE_IV' | 'WALLPAPER_LAYER_2' }`
* `baia_seed`: `{ seed: number | string }`
* `dossier_key`: `{ dossierId: 'origin', anchor: '## Access' }`

---

# 8) Scheduling & Rotation

### Rotation rules

* On each session start: pick an intercept (weighted)
* Update interval: every **3–7 minutes** (randomized) *only while Start Menu is open* OR update on each open
* Avoid repetition:

  * Maintain a “recently shown” ring buffer (last 10 ids)
  * Prefer not to repeat until buffer cycles

### Frequency

* Maintain 70/30 vibe/hook distribution.
* Ensure at least 1 hook appears within first 5–8 opens (so users discover it).

---

# 9) Persistence

Use your existing storage approach (localStorage or IndexedDB).

Persist:

* `seenInterceptIds: string[]`
* `solvedInterceptIds: string[]`
* `clearanceLevel: number` (start 3)
* `unlocks: Record<string, boolean>`
* `lastInterceptId: string`
* `lastShownAt: timestamp`

---

# 10) Rewards Engine

### Reward keys

Define a small registry:

```ts
export type RewardKey =
  | 'UNLOCK_CMD_INTERCEPTS'
  | 'UNLOCK_APP_INDEX'
  | 'WALLPAPER_LAYER_2'
  | 'CLEARANCE_IV';
```

### Solve logic

* A HOOK counts as solved when the user completes its action path:

  * reveal clicked
  * command executed
  * dossier opened via key
  * baia seed used (optional)
* On solve:

  * mark solved
  * apply reward if not already applied
  * increment `solveCount`
* When `solveCount >= 3` and clearance is III:

  * set clearance IV
  * apply clearance reward bundle (icon + wallpaper layer)

---

# 11) Integration Points

## 11.1 Start Menu

* Replace Pinned grid with `<InterceptsPanel />`

## 11.2 Brief Window (new lightweight app)

A small window that displays:

* intercept id
* headline + expanded body (5–12 lines)
* redactions (████) for flavor
* optional “action” button if hook suggests one

This should reuse your Dossier styling but smaller.

## 11.3 Terminal

Add support for:

* `intercepts` command to list recent
* optional `trace INT-xxxx`

These commands can just open Brief windows.

## 11.4 Wallpaper

Expose a state flag:

* `wallpaperBlueprintIntensity` or `wallpaperLayer`
  Then your wallpaper component adjusts blueprint opacity/contrast/scanline.

---

# 12) Content Guidelines (Anti-Cringe)

Hard rules:

* No invented clergy nouns (sanctum/reliquary/augury) in *most* drops
* No exclamation points
* Short, concrete, implicative
* Always plausible as a leak/memo/transcript fragment

Preferred diction:

* meeting, minutes, camera, drift, index, copy, badge, directory, timestamp, trace, page, floor, access, key, invite, record, endpoint

---

# 13) Phase 1 Deliverables Checklist

### UI

* [ ] `InterceptsPanel` in Start Menu (replaces Pinned)
* [ ] Hover hint + click behavior
* [ ] Recent dots/indicators (optional)

### Systems

* [ ] Intercepts content registry (JSON/TS)
* [ ] Rotation scheduler + anti-repeat buffer
* [ ] Persistence: seen/solved/clearance/unlocks
* [ ] Rewards registry + application logic

### Apps / Actions

* [ ] Brief window (mini dossier)
* [ ] Terminal commands: `intercepts`, optional `trace`

### Rewards

* [ ] Clearance IV bump after 3 solves
* [ ] At least 1 visible unlock (new app icon OR wallpaper layer)

### Content

* [ ] Initial pool: ~40 drops

  * ~28 vibe
  * ~12 hook

---

# 14) Future Extensions (Phase 2+)

* Multi-step hooks (but still “soft”)
* Clearance V+ unlocks
* A “decoder” app for Field Signal mode
* Drops that react to user behavior (music running, time of day, terminal history)
* Rare “interrupt” drops that appear outside Start Menu (extremely sparing)

---

## Recommended Names (UI)

* Panel title: **INTERCEPTS**
* Alternate: **DISPATCH**, **FIELD NOTES**, **BRIEF**

