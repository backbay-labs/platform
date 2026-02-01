/**
 * Trust policy catalog for venue gating and proof badges.
 */

import type { PolicyEnvelope, ProofBadge, TrustTier } from "@/types/trust";

export const TRUST_TIER_LABELS: Record<TrustTier, string> = {
  bronze: "Bronze",
  silver: "Silver",
  gold: "Gold",
};

export const TRUST_TIER_DESCRIPTIONS: Record<TrustTier, string> = {
  bronze: "Open venue with light guardrails.",
  silver: "Allowlisted egress with standard guards.",
  gold: "Strict isolation with full attestation.",
};

export const TRUST_POLICY_ENVELOPES: Record<TrustTier, PolicyEnvelope> = {
  bronze: {
    id: "policy-bronze",
    label: "Bronze Envelope",
    description: "Open egress with basic guardrails and light secret handling.",
    egressMode: "open",
    allowedDomains: [],
    forbiddenPaths: ["~/.ssh", ".env", "secrets/"],
    requiredGuards: ["forbidden_paths", "secret_redaction"],
    maxSecrets: 2,
  },
  silver: {
    id: "policy-silver",
    label: "Silver Envelope",
    description: "Allowlist egress, enforced tool gating, and scoped secrets.",
    egressMode: "allowlist",
    allowedDomains: ["github.com", "pypi.org", "registry.npmjs.org"],
    forbiddenPaths: ["~/.ssh", ".env", "secrets/", "deploy/"],
    requiredGuards: ["forbidden_paths", "egress_allowlist", "mcp_allowlist", "secret_redaction"],
    maxSecrets: 1,
  },
  gold: {
    id: "policy-gold",
    label: "Gold Envelope",
    description: "Deny-all egress with verified tooling and attested outputs.",
    egressMode: "deny_all",
    allowedDomains: ["github.com"],
    forbiddenPaths: ["~/.ssh", ".env", "secrets/", "deploy/", "infra/"],
    requiredGuards: ["forbidden_paths", "egress_deny", "mcp_allowlist", "secret_redaction", "attestation"],
    maxSecrets: 0,
  },
};

export const TRUST_TIER_ORDER: TrustTier[] = ["bronze", "silver", "gold"];

export function getPolicyEnvelope(tier: TrustTier): PolicyEnvelope {
  return TRUST_POLICY_ENVELOPES[tier];
}

export function buildProofBadge(tier: TrustTier): ProofBadge {
  switch (tier) {
    case "gold":
      return { receipt: "verified", attestation: "verified" };
    case "silver":
      return { receipt: "verified", attestation: "pending" };
    default:
      return { receipt: "pending", attestation: "missing" };
  }
}

export function formatProofStatus(status: ProofBadge["receipt"]): string {
  switch (status) {
    case "verified":
      return "Verified";
    case "pending":
      return "Pending";
    default:
      return "Missing";
  }
}
