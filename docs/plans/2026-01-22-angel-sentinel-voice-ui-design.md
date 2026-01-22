# Angel Sentinel Voice UI Redesign

**Date:** 2026-01-22
**Status:** Approved

## Overview

Redesign the Angel Sentinel interface to be voice-first with ambient presence. The radial menu becomes a 180° semicircle (top half only), and below the glyph a new conversation zone provides live captions and minimal text input.

## Layout Structure

```
┌─────────────────────────────────────┐
│      180° RADIAL MENU (top arc)     │
│         ╭─────────────────╮         │
│     ◯       ◯       ◯       ◯       │  ← Dynamic cardinals (user-configurable)
│         ╰───────┬─────────╯         │
│              ⚙ edit                 │  ← Small config link
├─────────────────┼───────────────────┤
│                 │                   │
│            ╭────┴────╮              │
│            │  GLYPH  │              │  ← Sentinel orb (center)
│            ╰────┬────╯              │
│                 │                   │
├─────────────────┼───────────────────┤
│                                     │
│     "Words appear like this"        │  ← Voice captions zone
│                                     │
│              > _                    │  ← Command line (when toggled)
│                                     │
│         🎤  [ 💬 ]                  │  ← Mic sigil, text toggle sigil
└─────────────────────────────────────┘
```

## Voice Captions Animation

The caption zone uses a "glowing inscription" effect with word-by-word reveal:

### Animation Sequence
1. **Word entrance** - Each word fades in (0 → 1 opacity) with 60ms stagger, accompanied by golden glow (`text-shadow: 0 0 12px #d4a84b`)
2. **Glow pulse** - As words land, glow intensifies briefly then settles (200ms pulse)
3. **Linger** - Complete line stays visible ~2 seconds after last word
4. **Dissolve** - Line fades out with glow dissipating (400ms ease-out)

### Typography
- Font: Cormorant or similar serif/display font matching Backbay aesthetic
- Size: 18-20px, generous letter-spacing
- Color: `rgba(212, 168, 75, 0.95)` with subtle text-shadow
- Alignment: Centered below glyph

### Multi-line Handling
- Longer thoughts stack (max 2-3 lines visible)
- Older lines dissolve as new ones appear
- No scroll - ephemeral captions, not a log

### Accessibility
- Respects `prefers-reduced-motion` - instant reveal, simple fade

## Ambient Presence & Voice Interaction

### Ambient Behavior
- On summon: contextual greeting ("Evening, Connor" / "Back again?" / "What's on your mind?")
- Glyph AVO state shifts to match speech tone
- Optional ambient observations between interactions (configurable frequency)

### Voice Input (Primary)
- Mic sigil pulses subtly when listening
- User speaks → glyph particles flow inward (attentive state)
- After user finishes → glyph shows thinking anchor, then responds

### Audio Output
- Agent speaks via Web Speech API or TTS service
- Captions sync to speech word boundaries
- Volume/mute control available but not prominent

### Control Sigils
- **Mic sigil**: Custom icon (concentric arcs / resonance symbol), shows listening state, tap to mute
- **Text sigil**: Custom icon (quill / inscription mark), toggles command line visibility

## Command Line Input

When text toggle is enabled:

```
              > _
```

- Minimal prompt character (`>` or `›`)
- Single line, no border - just gold text and blinking underscore cursor
- Enter sends message, input clears immediately
- Agent responds via voice + captions
- Escape or toggle hides input
- Stays visible until explicitly toggled off

## 180° Radial Menu

### Arc Layout
- Items distributed evenly across top 180° (left to right)
- 3-5 items visible, user-configurable
- 120px radius from glyph center
- Spring animation with stagger on summon

### Item Styling
- Same CardinalItem appearance (56px circles, gold border, dark fill)
- Hover: scale 1.1, glow intensifies
- Click with children: radial submenu expands outward

### Configuration
- Small "edit" text or gear sigil below arc center
- Low prominence: `rgba(212, 168, 75, 0.5)` until hover
- Click enters edit mode:
  - Available items shown in palette
  - Drag to reorder, toggle visibility
  - "Done" saves to localStorage

### Default Items
- Console (terminal)
- Lens (search/browse)
- Vault (files/storage)
- Avatar (user profile)

## Implementation Plan

### Files to Modify

1. **`packages/bb-ui/src/primitives/three/Sentinel/CardinalMenu.tsx`**
   - Restrict placement to 180° arc
   - Accept dynamic items from props/config
   - Add "edit" link

2. **`packages/bb-ui/src/primitives/three/Sentinel/RadialSubmenu.tsx`**
   - Update arc calculation for semicircle

### New Files

3. **`packages/bb-ui/src/primitives/atoms/VoiceCaptions/VoiceCaptions.tsx`**
   - Word-by-word reveal with golden glow
   - Timing sync, multi-line stacking, dissolve

4. **`apps/backbay/client/web/src/components/sentinel/SentinelConversation.tsx`**
   - Wraps VoiceCaptions + CommandLine + control sigils
   - Manages text toggle, mic state

5. **`apps/backbay/client/web/src/components/sentinel/sigils/MicSigil.tsx`**
   - Custom listening/muted icon

6. **`apps/backbay/client/web/src/components/sentinel/sigils/TextSigil.tsx`**
   - Custom text toggle icon

### State Updates

7. **`apps/backbay/client/web/src/state/sentinelStore.ts`**
   - Cardinal config preferences
   - Conversation state (listening, speaking, idle)

### Dependencies
- Web Speech API for voice recognition
- TTS service integration point (can stub initially)
