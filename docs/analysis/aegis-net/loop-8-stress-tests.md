# Loop 8 - Stress Tests (How This Fails, How It Recovers)

Date: 2026-01-24

This loop designs “game day” thinking for Aegis Net.
If you want capital providers to underwrite the protocol, you need:
- explicit stress scenarios,
- clear circuit breakers,
- and measurable leading indicators.

Primary inputs:
- `docs/aegis-net-economics-whitepaper.md` (stress scenarios + sensitivity analysis)
- `docs/specs/aegis-net-protocol.md` (assumptions + degradation modes)
- `docs/specs/cyntra-aegis-trust-infrastructure.md` (DA, objective liveness)
- `docs/analysis/aegis-net/loop-2-red-team.md` (failure modes)

## 0) The meta-risk: correlated failure

Most “protocol risk” discussions assume independent failures.
In reality, the worst cases are correlated:
- volatility spikes cause collateral shortfalls,
- which triggers verifier exits,
- which increases settlement delays and dispute rates,
- which further damages confidence and demand.

So stress testing must ask:
- what happens when multiple failure modes hit simultaneously?

## 1) Scenario catalog (expanded)

### Scenario A: Dispute spike (10x baseline)

What breaks:
- verifier capacity saturates,
- arbitration backlog grows,
- challenge windows become meaningless (can’t process),
- capital pools take unexpected drawdowns.

Leading indicators:
- dispute rate by tier,
- time-to-verify and time-to-finality distributions,
- verifier queue depth and claim latency,
- bundle fetch failures during challenges (DA pressure).

Circuit breakers:
- pause T2/T3 job intake if dispute rate > threshold for 48h,
- widen challenge windows automatically during spikes,
- increase challenger rewards temporarily (bootstrap challengers),
- raise minimum verifier stake / reduce max leverage to slow throughput.

### Scenario B: Verifier shortage (20-50% capacity loss)

What breaks:
- settlement time increases,
- buyers stop posting high-tier jobs,
- protocol revenue falls.

Leading indicators:
- active verifier count by tier,
- median task claim time,
- verifier churn rate,
- stake concentration (cartel risk rises as supply shrinks).

Circuit breakers:
- dynamic fee increases to attract verifiers,
- temporarily reduce tier requirements for low-risk jobs (but be explicit),
- emergency onboarding program (seed verifiers, credential fast-path),
- cap per-verifier task rate to reduce monopolization.

### Scenario C: Collusion / cartel event

What breaks:
- false PASS rates rise,
- buyers lose trust,
- challengers may not exist if DA is gated.

Leading indicators:
- re-verification mismatch rates,
- clustered behavior in verifier outcomes (correlated passes),
- stake concentration in verifier set,
- unusually low variance in transcripts (rubber-stamp signatures).

Circuit breakers:
- increase random re-verification rate,
- enforce anti-correlation constraints in quorum selection,
- increase assertion bonds on high-value jobs,
- “quarantine mode” for suspicious verifier clusters (reduce selection probability, require extra attestations).

### Scenario D: Data availability incident (withholding / outage)

What breaks:
- verification cannot happen,
- challenges cannot happen,
- optimistic settlement becomes unsafe.

Leading indicators:
- bundle fetch success rate from multiple regions,
- % of receipts with replicated DA (multiple sources),
- signed URL expiry failures during challenge windows.

Circuit breakers:
- do not finalize settlement for receipts whose bundles fail availability checks,
- slash DA bond (if defined) or halt payouts until bundles are retrievable,
- require replication to a public DA system for public-tier jobs,
- extend challenge windows to account for DA recovery time.

### Scenario E: Chain congestion / downtime (court chain liveness loss)

What breaks:
- settlement finality delays,
- challenges cannot be posted,
- some actors may be unable to exit positions.

Leading indicators:
- transaction inclusion time,
- mempool congestion,
- oracle heartbeat staleness.

Circuit breakers:
- batch more aggressively (Merkle roots),
- move non-critical attestations offchain during congestion,
- pause new high-tier jobs if the court chain cannot accept challenges reliably.

### Scenario F: Collateral crash / volatility spike (50% drop)

What breaks:
- stake deterrence weakens exactly when adversaries are most incentivized,
- liquidations trigger socialized loss,
- capital providers flee.

Leading indicators:
- collateral health factors,
- oracle divergence and staleness,
- withdrawal queue size (run risk),
- correlation between dispute rate and collateral volatility.

Circuit breakers:
- fail-closed haircut updates (disable volatile assets on oracle uncertainty),
- raise collateral requirements (but beware pro-cyclicality),
- pause high-leverage products (tranches/insurance) until volatility stabilizes,
- enforce longer unbonding during stress (again, pro-cyclicality tradeoff).

### Scenario G: Protocol bug / exploit (smart contract)

What breaks:
- capital loss,
- loss of credibility,
- “court” becomes unreliable.

Leading indicators:
- anomaly detection on contract calls,
- monitoring of upgrade keys and timelocks,
- independent audits + formal verification status.

Circuit breakers:
- emergency pause that halts new jobs and withdrawals (with clear governance constraints),
- “safe mode” that allows claim settlement only from a conservative reserve,
- pre-written incident response runbooks.

## 2) The “circuit breaker design” principle

Circuit breakers should be:
- objective (triggered by measurable thresholds),
- bounded (no permanent emergency states without governance),
- and preferably tier-specific (don’t nuke the whole market for a localized issue).

If circuit breakers are purely discretionary, allocators will price in governance risk heavily.

## 3) Monitoring: the minimum dashboard that matters

To underwrite the system, you need a handful of time-series that cannot be faked:
- dispute rate by tier (and by job family)
- replay success rate by job family (T1 eligibility boundary)
- bundle availability SLO (fetch success during challenge windows)
- re-verification mismatch rate (rubber-stamping detector)
- stake concentration metrics (cartel risk)
- time-to-finality distributions (tail latency matters)

Without these, “security claims” remain qualitative.

## 4) A stress-testing program (what to run internally)

Before public launch:

1) Fraud injection tests
- generate synthetic “bad bundles” and confirm challengers/verifiers catch them.

2) DA chaos
- randomly make bundles unavailable and confirm settlement does not finalize incorrectly.

3) Verifier cartel simulation
- simulate correlated false PASS from a subset of verifiers; confirm re-verification detects it and penalties trigger.

4) Volatility regime shift
- model collateral crashes and run liquidation waterfall simulations; quantify tail loss for LPs.

5) Chain liveness degradation
- simulate delayed posting; confirm challenge windows and settlement behavior remain safe.

The output should be a reproducible report (seeded simulation) that can be re-run by auditors.

## 5) Capital-provider specific stress questions

If you are offering “yield” to capital providers, they will ask:
- worst-case drawdown under correlated disputes + collateral crash,
- how slashing socialization works (who eats losses first),
- and whether exits are gated exactly when risk rises (liquidity mismatch).

You should be able to answer with:
- explicit waterfall rules,
- explicit lockup and exit constraints,
- and historical/simulated loss curves by tier.

If you can’t, the only honest framing is:
- “experimental underwriting with bounded caps”, not “stable APY”.

