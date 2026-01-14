/**
 * TrustPanel - Verification status for kernel runs
 *
 * Displays cryptographic verification of run receipts including:
 * - Kernel, verifier, and provider signatures
 * - External attestations (Rekor, EAS, Solana)
 * - Receipt metadata
 */
import { useState, useEffect } from "react";
import { VerificationDetails } from "@cyntra/verify-react";
import type { SignedRunReceipt, PublicKeySet } from "@cyntra/verify";
import { getRunReceipt } from "@/services/runService";

// Default public keys for verification
// In production, these would come from the kernel config or be fetched
const DEFAULT_PUBLIC_KEYS: PublicKeySet = {
  kernel: process.env.CYNTRA_KERNEL_PUBKEY ?? "",
  verifier: process.env.CYNTRA_VERIFIER_PUBKEY,
  provider: process.env.CYNTRA_PROVIDER_PUBKEY,
};

interface TrustPanelProps {
  runId: string;
  baseUrl: string;
  publicKeys?: PublicKeySet;
}

export function TrustPanel({ runId, baseUrl, publicKeys = DEFAULT_PUBLIC_KEYS }: TrustPanelProps) {
  const [receipt, setReceipt] = useState<SignedRunReceipt | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    async function loadReceipt() {
      setIsLoading(true);
      setError(null);

      try {
        const data = await getRunReceipt(baseUrl, runId);
        if (mounted) {
          setReceipt(data);
          if (!data) {
            setError("No receipt found for this run");
          }
        }
      } catch (e) {
        if (mounted) {
          setError(e instanceof Error ? e.message : "Failed to load receipt");
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    }

    loadReceipt();

    return () => {
      mounted = false;
    };
  }, [runId, baseUrl]);

  if (isLoading) {
    return (
      <div className="trust-panel trust-panel-loading">
        <div className="trust-panel-header">
          <span className="trust-panel-title">Trust Verification</span>
          <span className="trust-badge trust-badge-pending">Loading...</span>
        </div>
        <div className="trust-panel-skeleton">
          <div className="skeleton-line" />
          <div className="skeleton-line short" />
          <div className="skeleton-line" />
        </div>
      </div>
    );
  }

  if (error || !receipt) {
    return (
      <div className="trust-panel trust-panel-empty">
        <div className="trust-panel-header">
          <span className="trust-panel-title">Trust Verification</span>
          <span className="trust-badge trust-badge-none">No Receipt</span>
        </div>
        <div className="trust-panel-message">
          {error ?? "This run does not have a signed receipt yet."}
        </div>
      </div>
    );
  }

  // Skip rendering if no kernel public key is configured
  if (!publicKeys.kernel) {
    return (
      <div className="trust-panel trust-panel-unconfigured">
        <div className="trust-panel-header">
          <span className="trust-panel-title">Trust Verification</span>
          <span className="trust-badge trust-badge-none">Unconfigured</span>
        </div>
        <div className="trust-panel-message">
          Verification keys not configured. Set CYNTRA_KERNEL_PUBKEY to enable verification.
        </div>
      </div>
    );
  }

  return (
    <div className="trust-panel">
      <VerificationDetails
        receipt={receipt}
        publicKeys={publicKeys}
        style={{
          backgroundColor: "var(--surface-1)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-md)",
          fontFamily: "var(--font-sans)",
        }}
      />
    </div>
  );
}
