# Cyntra Realm Economy and Product Shift Spec

**Version:** 0.2.0-draft
**Status:** Research + Directional
**Date:** 2026-01-12

## Executive Summary

Cyntra shifts from a tool-first platform to a realm-first economy. Players run realms that behave like hedge funds and market makers. The core loop is collateral -> compute -> fab runs -> verified goods -> market liquidity -> reinvestment. Trust is enforced by Aegis Net, which turns outputs into tradeable proof-backed assets.

This spec defines the product shift, the economy loop, the UI shift, and a phased plan. It references:
- `docs/specs/cyntra-aegis-trust-infrastructure.md` for verification, settlement, leasing
- `docs/specs/realm_navigator_spec.md` for realm navigation and command UX
- `docs/specs/cyntra-ui-fab-loop.md` for automated UI evolution

## 1. Goals and Non-goals

### Goals
- Make realms feel like playable hedge funds with visible production capacity.
- Tie progress to verified output quality and economic efficiency, not raw spend.
- Make trust enforcement part of the game loop (verification, tiers, slashing).
- Support a lease economy: agents, factories, verifiers, and compute.
- Align UI with the new fantasy (portfolio terminal + realm HQ).

### Non-goals (v0)
- Full onchain settlement or DAO governance.
- Open-ended scripting inside the desktop app.
- A single global exchange on day one.

## 2. The Fantasy and Core Loop

**Fantasy:** You are not playing a game. You run a realm: a studio, a factory, and a market venue. Your edge is production alpha.

**Loop:**
Deposit collateral -> allocate risk and compute -> run fab swarms -> sell/license verified goods -> reinvest -> climb leaderboards.

## 3. Pillars

1) **Realm HQ**
- Realms are explorable 3D headquarters that visualize pipeline capacity and portfolio composition.
- Realm visuals reflect the operator style (market maker, factory baron, research lab).

2) **Collateral as capability**
- Deposit is a bond, not an investment.
- Collateral unlocks compute credits, concurrency slots, and risk budget.
- Cooldown withdrawal and objective slashing discourage abuse.

3) **Proof-backed assets**
- Every asset has provenance and quality signals.
- Verified badges increase liquidity and price stability.

4) **Markets as gameplay**
- Listings, auctions, and pools are part of the world (kiosks, trading floors).
- Market making is a core strategy, not a side feature.

5) **Trust as economic enforcement**
- Aegis guards and verifiers produce objective signals that release escrow or trigger slashing.
- Higher trust tiers unlock higher-value venues.

## 4. Asset Classes and Positions

- 3D assets: props, characters, environments, materials, VFX.
- World modules: biomes, city blocks, quests, NPC packs.
- Blueprints: manifests, procedural graphs, render rigs.
- Critics and verifiers: quality gates as products.
- Pipelines-as-a-service: LOD, bake, navmesh, collider factories.
- Indices and bundles: curated packs or weighted baskets.

Each asset ships with:
- provenance (RunReceipt, bundle hash)
- quality signals (gate reports)
- compatibility badges (engine/toolchain ready)
- lineage (forks, derivative royalties)

## 5. Market Structure

### 5.1 Exchange primitives
- Listings: fixed price, auction, or negotiated.
- Bids/asks: market maker quoting for inventory-based trades.
- Royalties: enforceable on forks and derivatives.

### 5.2 Liquidity pools
- For high-volume categories, pooled liquidity with fee capture.
- Pools can be run by realm operators or guilds.

### 5.3 Indices and structured products
- Curated bundles and weighted indices.
- Auto-rebalanced strategy vaults (later phase).

## 6. Pricing Models

- Fixed per job.
- Per-minute compute rental.
- Per-artifact output.
- Success bonus on gate pass or adoption.
- Subscription for throughput guarantees.
- Auction for scarce services (elite verifiers).

## 7. Trust Tiers and Venues

- Bronze: minimal staking, buyer acceptance.
- Silver: gate pass and signed receipts.
- Gold: verifier quorum, escrow strict.
- Black: strong identity (VC), cleanroom execution only.

Trust tier determines:
- allowed listings
- escrow rules
- minimum policy envelope
- required verification depth

## 8. Exploration Loop and Demand Signals

Exploration produces alpha inputs:
- rare seeds and procedural motifs
- style relics and palette fragments
- scan data for critics
- blueprint fragments unlocking new pipelines
- quests and contracts that reveal demand

Hubs and trade routes form the social topology.

## 9. Leaderboards and Progression

Leaderboards reward skill, not spend:
- alpha: profit above benchmark index
- efficiency: profit per compute
- risk-adjusted: stability under budget
- quality: gate pass rate, refund rate
- liquidity: spreads and depth provided
- cultural impact: forks, visitors, collaborations
- exploration: discoveries and rare finds

Progression unlocks:
- higher compute tiers
- advanced verifier tools
- realm expansion slots
- premium execution providers

## 10. App and UI Shift

The app should feel like a trading terminal fused with an explorable HQ.

Primary surfaces:
- Realm view: 3D HQ, factories, kiosks, live jobs.
- Portfolio terminal: positions, PnL, risk, exposure by theme.
- Market desk: listings, bids/asks, pools, indices.
- Factory ops: job queue, cost, throughput, gate status.
- Verification hub: receipts, attestations, disputes.
- Vault: collateral, credits, risk budget, cooldowns.

UX references:
- Realm navigation and commands: `docs/specs/realm_navigator_spec.md`
- Automated UI evolution: `docs/specs/cyntra-ui-fab-loop.md`

### 10.1 Realm HQ Wireframe (Primary Surface)

```
┌────────────────────────────────────────────────────────────────────────────┐
│ Realm Navigator ─ Realm: Atlas City ▾  ─  Search/Command ─  Credits 1280    │
├───────────────┬───────────────────────────────────────────────┬────────────┤
│ Ops Strip     │ 3D Realm View (HQ)                             │ Context    │
│ (Live Jobs)   │                                                │ Panel      │
│               │   [Factory Block]   [Market Kiosk]             │ ┌────────┐ │
│ ┌───────────┐ │                                                │ │Selection│ │
│ │ Job #2049 │ │                [Gallery Dock]                  │ │Factory  │ │
│ │ Pass: 92% │ │                                                │ │Status   │ │
│ └───────────┘ │   [Verifier Tower]    [Vault Shrine]           │ ├────────┤ │
│ ┌───────────┐ │                                                │ │Actions │ │
│ │ Job #2050 │ │                                                │ │run/lease│ │
│ │ Gate: QA  │ │                                                │ ├────────┤ │
│ └───────────┘ │                                                │ │Signals │ │
│               │                                                │ │gate/aq  │ │
├───────────────┴───────────────────────────────────────────────┴────────────┤
│ Fabrication Queue ▸ 4 running · 2 blocked · 1 quarantined                   │
└────────────────────────────────────────────────────────────────────────────┘
```

### 10.2 Portfolio Terminal Wireframe (Trading Surface)

```
┌────────────────────────────────────────────────────────────────────────────┐
│ Portfolio Terminal  ─  Realm: Atlas City  ─  Season 3  ─  Alpha +14.2%      │
├───────────────┬───────────────────────────────────────────────┬────────────┤
│ Filters       │ Holdings / Positions                           │ PnL + Risk │
│ Asset Class   │ ┌───────────────┬────────┬────────┬──────────┐ │ ┌────────┐ │
│ Style Tag     │ │ Asset         │ Qty    │ Mkt Val│ Verified │ │ │PnL Chart│ │
│ Engine Tag    │ ├───────────────┼────────┼────────┼──────────┤ │ └────────┘ │
│ Trust Tier    │ │ Neon District │ 12     │ 4,920  │ Gold     │ │ ┌────────┐ │
│               │ │ Forest Biome  │  8     │ 2,110  │ Silver   │ │ │Risk Box │ │
│               │ │ LOD Pipeline  │  1     │ 1,400  │ Gold     │ │ │VaR/Shar│ │
│               │ └───────────────┴────────┴────────┴──────────┘ │ └────────┘ │
├───────────────┴───────────────────────────────────────────────┴────────────┤
│ Exposure by Theme  ▸  Cyberpunk 35% · Fantasy 25% · Nature 18% · Other 22%  │
└────────────────────────────────────────────────────────────────────────────┘
```

## 11. LeaseContract Schema and Hash Anchoring

### 11.1 Canonical LeaseContract Schema

The LeaseContract is the canonical object binding economics to policy. The JSON schema lives at:
`kernel/schemas/lease-contract.schema.json`.

Key fields:
- `lease_type`: agent | factory | verifier | capacity | strategy
- `manifest_ref`: hash + uri for the work order
- `policy_envelope`: SecurityPolicy hash + overrides + trust tier
- `pricing` and `settlement`: objective payout rules
- `proof_requirements`: receipt + bundle + attestations

### 11.2 Hash Anchoring Flow

1. **Draft contract**: requester and lessor agree on terms and produce a LeaseContract JSON.
2. **Canonicalize**: JSON canonical encoding (sorted keys, no whitespace, UTF-8), excluding `signatures`.
3. **Hash**: `lease_hash = sha256(canonical_bytes)` with `0x` hex encoding.
4. **Anchor**:
   - include `lease_hash` in the manifest metadata (work order context),
   - emit `LEASE_CREATED` and `LEASE_ANCHORED` ledger events,
   - attach `lease_hash` to RunReceipt provenance for the run,
   - optionally publish to onchain registry or transparency log.
5. **Verify**: verifiers recompute hash from the stored LeaseContract and confirm anchoring.

Anchor sources of truth (ranked):
- RunReceipt + proof bundle (local, always)
- Attestation registry (shared, optional)
- Onchain registry (public, optional)

## 12. Plan and Phases

### Phase 0: Narrative + contracts
- Ship this spec and a single canonical loop.
- Define collateral -> credits conversion and risk budget formula.

### Phase 1: Vault + Realm Hub
- Vault deposit, credit burn, concurrency caps.
- Minimal realm hub with gallery + storefront.

### Phase 2: Fab runs + proof + market listing
- Produce assets with proof bundle and quality signals.
- List assets with provenance and badges.

### Phase 3: Leaderboards + trust tiers
- Multi-metric leaderboards.
- Tiered venues with policy envelopes.

### Phase 4: Leasing economy
- Agent/factory/verifier leases.
- Escrow settlement and objective slashing.

### Phase 5: Market maker mechanics
- Pools, indices, and strategy vaults.
- Bid/ask quoting interfaces.

### Phase 6: Exploration expansion
- Rare seeds, quests, discovery-based demand.
- Realm portals and trade routes.

## 13. Open Questions

- Benchmark index definition for alpha scoring.
- Collateral to credit pricing and cooldown policy.
- Economic sinks and seasonal resets to prevent inflation.
- Reputation weighting across heterogeneous services.
- Minimum objective evidence to resolve disputes.

## 14. Next Iteration Targets

- Add portfolio math model for PnL and exposure.
- Integrate `lease_hash` into RunReceipt provenance and ledger events.
- Align leaderboards with Aegis receipts and gate metrics.
