/**
 * Trust & provenance types shared across marketplace + leasing.
 */

export type TrustTier = "bronze" | "silver" | "gold";

export type ProofStatus = "missing" | "pending" | "verified";

export interface PolicyEnvelope {
  id: string;
  label: string;
  description: string;
  egressMode: "open" | "allowlist" | "deny_all";
  allowedDomains: string[];
  forbiddenPaths: string[];
  requiredGuards: string[];
  maxSecrets: number;
}

export interface ProofBadge {
  receipt: ProofStatus;
  attestation: ProofStatus;
}
