# BAIA Phase 4: Game Integration

> **BackBay Imperium integration - Assets, abilities, familiars, synergies**

## Overview

Integrate sigils into BackBay Imperium as tiered artifacts with powers ranging from cosmetic display to living familiar companions.

**Duration:** 8-10 weeks equivalent work
**Working directory:** `.worktrees/baia-phase-4`
**Branch:** `feature/baia-phase4-game`

## Prerequisites

- Phase 3 complete (3D mesh generation)
- Godot 4 project (`apps/backbay/game/`)

## Power by Rarity

| Rarity | Capabilities |
|--------|--------------|
| Common | Cosmetic only (pendant, cube, profile) |
| Uncommon | + Passive buff (trait → stat mapping) |
| Rare | + Active ability (element → power) |
| Legendary | + Enhanced buffs + Summoning catalyst |
| Mythic | + All powers doubled + Living familiar |

## Workstreams (Execute in Parallel with Subagents)

### Workstream 4A: Game Asset Pipeline

**Location:** `fab/sigils/` + `kernel/src/cyntra/core/adapters/sigil.py`

Convert sigils to Godot-ready assets:

```python
# sigil.py adapter
class SigilAssetAdapter:
    def generate_resource_pack(self, sigil: Sigil) -> Path:
        """Generate .tres + .glb for Godot import"""
        # 1. Generate 3D mesh from geometry
        # 2. Create material with sigil colors
        # 3. Add glow shader
        # 4. Package as resource pack
```

Tasks:
1. Create sigil → GLB pipeline in kernel
2. Add Godot material generation
3. Create sigil.tres resource template
4. Add glow/emission shader
5. Create asset validation gate
6. Add CLI: `fab-sigil --id <sigil_id> --output <dir>`
7. Tests for asset generation

### Workstream 4B: Inventory System

**Location:** `apps/backbay/game/scripts/sigil/`

Manage player's sigil collection:

```gdscript
# SigilInventory.gd
class_name SigilInventory extends Node

var sigils: Array[SigilData] = []
var equipped_slots: Dictionary = {
    "primary": null,
    "secondary": null,
    "tertiary": null
}

func add_sigil(sigil: SigilData) -> void
func equip_sigil(sigil_id: String, slot: String) -> void
func get_active_synergies() -> Array[Synergy]
```

Tasks:
1. Create `SigilData` resource class
2. Create `SigilInventory` autoload
3. Add inventory persistence (save/load)
4. Create inventory UI panel
5. Add sigil detail view
6. Create equip/unequip flow
7. Tests for inventory operations

### Workstream 4C: Cosmetic Layer

**Location:** `apps/backbay/game/scripts/sigil/cosmetic/`

Display sigils in-world:

Tasks:
1. Create `SigilPendant` wearable node
2. Create `SigilCube` housing decoration
3. Create `SigilProfile` UI badge
4. Add sigil glow effects
5. Create sigil rotation animation
6. Add rarity-based particle effects
7. Integrate with character customization

### Workstream 4D: Passive Buff System

**Location:** `apps/backbay/game/scripts/sigil/buffs/`

Trait-to-stat mapping (Uncommon+):

```gdscript
# SigilBuffs.gd
const SYMMETRY_BUFFS = {
    "bilateral": {"defense": 0.05},
    "radial4": {"speed": 0.05},
    "radial6": {"crit": 0.05},
    "radial8": {"all_stats": 0.03},
    "perfect": {"all_stats": 0.05},
}

const ELEMENT_BUFFS = {
    "eye": {"perception": 0.1},
    "spiral": {"dodge": 0.08},
    "star": {"damage": 0.08},
    "void": {"stealth": 0.1},
    "flame": {"attack_speed": 0.08},
    "crown": {"team_aura": 0.05},
}
```

Tasks:
1. Create buff calculation system
2. Add stat modifier framework
3. Create buff UI indicators
4. Add buff stacking rules
5. Integrate with combat system
6. Tests for buff calculations

### Workstream 4E: Active Abilities

**Location:** `apps/backbay/game/scripts/sigil/abilities/`

Element-based powers (Rare+):

| Element | Ability | Description |
|---------|---------|-------------|
| Eye | Reveal | Pulse reveals hidden, 8s, 45s CD |
| Spiral | Phase Dash | Teleport through walls, 20s CD |
| Star | Radiant Burst | AoE blind + damage buff, 60s CD |
| Void | Shadow Cloak | Invisibility 6s, 40s CD |
| Flame | Immolation Aura | Damage aura 10s, 50s CD |
| Crown | Rally | Team attack speed buff, 90s CD |

Tasks:
1. Create `SigilAbility` base class
2. Implement all 6 element abilities
3. Add cooldown system
4. Create ability UI (hotbar)
5. Add visual effects for each ability
6. Add sound effects
7. Tests for ability mechanics

### Workstream 4F: Summoning System

**Location:** `apps/backbay/game/scripts/sigil/summons/`

Summon entities (Legendary+):

| Element | Summon | Duration |
|---------|--------|----------|
| Eye | Watcher Construct | 30s |
| Spiral | Vortex Portal | 20s |
| Star | Guardian Prism | 15s |
| Void | Void Rift | 10s |
| Flame | Inferno Elemental | 25s |
| Crown | Banner of Dominion | 20s |

Tasks:
1. Create `SigilSummon` base class
2. Implement all 6 summon types
3. Add summon spawn/despawn
4. Create summon AI (behavior trees)
5. Add visual effects
6. Integrate with ability system
7. Tests for summon behavior

### Workstream 4G: Familiar System

**Location:** `apps/backbay/game/scripts/sigil/familiar/`

Persistent AI companion (Mythic only):

```gdscript
# SigilFamiliar.gd
class_name SigilFamiliar extends CharacterBody3D

var familiar_name: String  # Generated from seed
var personality: Dictionary  # From traits
var memories: Array[FamiliarMemory]

func speak(context: String) -> String  # LLM dialogue
func assist_combat(enemy: Enemy) -> void
func evolve_appearance() -> void  # Based on play patterns
```

Tasks:
1. Create `SigilFamiliar` base class
2. Add name generation from seed
3. Create personality system from traits
4. Add memory/relationship tracking
5. Integrate LLM for dialogue (via BFF)
6. Create familiar AI (combat assist)
7. Add appearance evolution system
8. Tests for familiar behavior

### Workstream 4H: Synergy System

**Location:** `apps/backbay/game/scripts/sigil/synergy/`

Bonuses for sigil combinations:

| Synergy | Requirement | Bonus |
|---------|-------------|-------|
| Same Epoch | All sigils from same epoch | +5% all stats |
| Element Mastery | 3+ same element | Element bonus |
| Symmetry Set | One of each type | +10% stats, knockback immunity |
| Lineage Chain | Sigil + its fork | No cooldown 10s on trigger |
| Ritual Bond | From shared ritual | +15% damage near co-participant |

Tasks:
1. Create synergy detection system
2. Implement all 5 synergy types
3. Add synergy UI indicators
4. Create synergy activation effects
5. Integrate with buff system
6. Tests for synergy detection

### Workstream 4I: In-World Discovery

**Location:** `apps/backbay/game/scripts/sigil/discovery/`

Find sigils in the game world:

Tasks:
1. Create `SigilFragment` collectible
2. Add sigil shrines (generation points)
3. Create discovery animations
4. Add world-generated sigils (epoch-based)
5. Create sigil merchant NPC
6. Tests for discovery mechanics

## Execution Pattern

```
Subagent-driven parallel execution:

4A (Pipeline) ──────┐
4B (Inventory) ─────┤
4C (Cosmetic) ──────┤
4D (Buffs) ─────────┼── First wave (foundation)
4E (Abilities) ─────┤
                    │
After 4A-4E:        │
                    │
4F (Summons) ───────┤
4G (Familiar) ──────┼── Second wave (advanced)
4H (Synergy) ───────┤
4I (Discovery) ─────┘

After all complete:
- Integration testing in Godot
- Use finishing-a-development-branch
```

## Success Criteria

- [ ] Sigils appear as 3D assets in game
- [ ] Inventory system works
- [ ] Cosmetics display correctly
- [ ] Passive buffs apply to stats
- [ ] Active abilities work with cooldowns
- [ ] Summons spawn and behave
- [ ] Familiars follow and speak
- [ ] Synergies detect and apply
- [ ] Discovery mechanics work
- [ ] All tests pass (target: 150+ new tests)

## Commands

```bash
# Setup worktree
git worktree add .worktrees/baia-phase-4 -b feature/baia-phase4-game

# Run Godot tests
cd .worktrees/baia-phase-4/apps/backbay/game
godot --headless --script res://tests/run_tests.gd

# Kernel tests
cd .worktrees/baia-phase-4/kernel
pytest tests/unit/adapters/test_sigil.py -v
```
