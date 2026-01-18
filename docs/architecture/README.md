# Architecture Specs (Universe / Evolution / Memory)

These documents turn the “Universe Development Environment” idea into concrete, implementable subsystems.

Core definitions (shared vocabulary):
- **Universe** = governance bundle: what we optimize + how we’re allowed to operate + what we remember + what evidence counts.
- **Genome** = explicit knobs we allow to change.
- **Swarm** = coordination/search strategy over genomes.
- **Frontier** = persistent “best-known evidence” set (multi-objective, versioned, replayable).

Specs:
- `docs/architecture/universe-governance.md` — policies, determinism, evidence contracts, on-disk layout.
- `docs/architecture/agent-swarms.md` — agent roles, swarm topologies, multi-fidelity/explore-exploit/adversarial patterns.
- `docs/architecture/genome-surfaces.md` — genome surface schema, mutation operators, determinism/canonicalization rules.
- `docs/architecture/frontiers-evidence-shelf.md` — frontier updates, regression tracking, determinism score, best-known shelf/gallery.
- `docs/architecture/universe-blueprints.md` — three concrete universe designs: Fab shipping, code evolution, research/sim.
- `docs/architecture/galaxy-v1.md` — Galaxy control plane: Universe-as-World, meta-frontiers, and routing.
- `docs/architecture/backbay-industries-verified-autonomy.md` — Map Backbay Industries (verified autonomy) onto repo components (Aegis/Membrane/Dojo/Solana).
- `docs/architecture/backbay-platform-architecture.md` — End-to-end Backbay platform architecture (control/execution/verification planes).
- `docs/architecture/backbay-app-backend-architecture.md` — Backbay OS app backend proposal (Supabase + BFF + Membrane + Verify + Kernel).
- `docs/architecture/aegis-net.md` — Aegis Net architecture: control/data planes, offchain/onchain components, flows, threat model.
- `docs/architecture/protocol-surface-map.md` — Inventory of all major Web3/security protocol surfaces and how they bind to `receiptHash`.
- `docs/architecture/verifier-playbook.md` — Practical L0→L3 verification checklist and failure modes (receipt-first).
- `docs/architecture/marketplace-to-solana-mapping.md` — Mapping of marketplace OpenAPI surfaces to Solana programs/instructions (receipt-first).

Related (overview-level):
- `docs/universe.md`
- `docs/universe-evolution-quickstart.md`
