import { useState, useCallback } from 'react';
import type {
  MintStep,
  MintState,
  MintFormData,
  MintableArtifact,
  Provenance,
  SafetyCheck,
  Listing,
  CreatorSplit,
  VerificationTier,
} from './types';
import { DEFAULT_MINT_FORM, PLATFORM_BPS } from './types';

export interface UseMintActions {
  // Navigation
  goToStep: (step: MintStep) => void;
  nextStep: () => void;
  prevStep: () => void;

  // Artifact selection
  setArtifacts: (artifacts: MintableArtifact[]) => void;
  addArtifact: (artifact: MintableArtifact) => void;
  removeArtifact: (artifactId: string) => void;

  // Form data
  updateFormData: (updates: Partial<MintFormData>) => void;
  setCreatorSplits: (splits: CreatorSplit[]) => void;
  setAgentProviderBps: (bps: number) => void;
  setResaleRoyaltyBps: (bps: number) => void;

  // Operations
  loadProvenance: () => Promise<void>;
  runSafetyChecks: () => Promise<void>;
  submitMint: () => Promise<void>;

  // Reset
  reset: () => void;
}

const STEP_ORDER: MintStep[] = ['select', 'configure', 'royalties', 'provenance', 'safety', 'confirm', 'minting', 'complete'];

const INITIAL_STATE: MintState = {
  step: 'select',
  artifacts: [],
  formData: DEFAULT_MINT_FORM,
  provenance: null,
  safetyChecks: [],
  isLoading: false,
  error: null,
  listing: null,
};

export function useMint(): [MintState, UseMintActions] {
  const [state, setState] = useState<MintState>(INITIAL_STATE);

  // Navigation
  const goToStep = useCallback((step: MintStep) => {
    setState((prev) => ({ ...prev, step, error: null }));
  }, []);

  const nextStep = useCallback(() => {
    const currentIndex = STEP_ORDER.indexOf(state.step);
    if (currentIndex < STEP_ORDER.length - 1) {
      setState((prev) => ({ ...prev, step: STEP_ORDER[currentIndex + 1], error: null }));
    }
  }, [state.step]);

  const prevStep = useCallback(() => {
    const currentIndex = STEP_ORDER.indexOf(state.step);
    if (currentIndex > 0) {
      setState((prev) => ({ ...prev, step: STEP_ORDER[currentIndex - 1], error: null }));
    }
  }, [state.step]);

  // Artifact selection
  const setArtifacts = useCallback((artifacts: MintableArtifact[]) => {
    setState((prev) => ({
      ...prev,
      artifacts,
      // Auto-populate title if single artifact
      formData: artifacts.length === 1
        ? { ...prev.formData, title: prev.formData.title || artifacts[0].name }
        : prev.formData,
    }));
  }, []);

  const addArtifact = useCallback((artifact: MintableArtifact) => {
    setState((prev) => {
      if (prev.artifacts.some((a) => a.id === artifact.id)) {
        return prev;
      }
      const newArtifacts = [...prev.artifacts, artifact];
      return {
        ...prev,
        artifacts: newArtifacts,
        formData: newArtifacts.length === 1
          ? { ...prev.formData, title: prev.formData.title || artifact.name }
          : prev.formData,
      };
    });
  }, []);

  const removeArtifact = useCallback((artifactId: string) => {
    setState((prev) => ({
      ...prev,
      artifacts: prev.artifacts.filter((a) => a.id !== artifactId),
    }));
  }, []);

  // Form data
  const updateFormData = useCallback((updates: Partial<MintFormData>) => {
    setState((prev) => ({
      ...prev,
      formData: { ...prev.formData, ...updates },
    }));
  }, []);

  const setCreatorSplits = useCallback((splits: CreatorSplit[]) => {
    setState((prev) => ({
      ...prev,
      formData: { ...prev.formData, creator_splits: splits },
    }));
  }, []);

  const setAgentProviderBps = useCallback((bps: number) => {
    setState((prev) => ({
      ...prev,
      formData: { ...prev.formData, agent_provider_bps: bps },
    }));
  }, []);

  const setResaleRoyaltyBps = useCallback((bps: number) => {
    setState((prev) => ({
      ...prev,
      formData: { ...prev.formData, resale_royalty_bps: bps },
    }));
  }, []);

  // Load provenance from artifact run history
  const loadProvenance = useCallback(async () => {
    setState((prev) => ({ ...prev, isLoading: true, error: null }));

    try {
      // Simulate API call - in real implementation this would call BFF
      await new Promise((resolve) => setTimeout(resolve, 800));

      // Build provenance from artifacts
      const runs = state.artifacts
        .filter((a) => a.run_id)
        .map((a) => ({
          id: a.run_id!,
          agent_name: a.creator_name,
          toolchain: a.creator_type === 'agent' ? 'agent-generated' : 'manual',
          timestamp: a.created_at,
          cost_usd: Math.random() * 0.5,
        }));

      const provenance: Provenance = {
        runs,
        total_cost_usd: runs.reduce((sum, r) => sum + r.cost_usd, 0),
        receipt_hash: runs.length > 0
          ? `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}`
          : null,
      };

      // Generate provenance summary
      const modelsUsed = [...new Set(state.artifacts.filter(a => a.creator_type === 'agent').map(a => a.creator_name))];
      const summary = modelsUsed.length > 0
        ? `Created with AI assistance using: ${modelsUsed.join(', ')}. ${runs.length} agent run(s), total cost $${provenance.total_cost_usd.toFixed(2)}.`
        : 'Created manually without AI assistance.';

      setState((prev) => ({
        ...prev,
        provenance,
        formData: { ...prev.formData, provenance_summary: summary },
        isLoading: false,
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error: 'Failed to load provenance data',
      }));
    }
  }, [state.artifacts]);

  // Run safety checks
  const runSafetyChecks = useCallback(async () => {
    setState((prev) => ({
      ...prev,
      isLoading: true,
      error: null,
      safetyChecks: [
        { check: 'malware', status: 'pending' },
        { check: 'plagiarism', status: 'pending' },
        { check: 'copyright', status: 'pending' },
        { check: 'secrets', status: 'pending' },
      ],
    }));

    // Simulate sequential checks
    const checks: SafetyCheck[] = [];

    for (const checkType of ['malware', 'plagiarism', 'copyright', 'secrets'] as const) {
      await new Promise((resolve) => setTimeout(resolve, 600));

      const result: SafetyCheck = {
        check: checkType,
        status: Math.random() > 0.1 ? 'passed' : Math.random() > 0.5 ? 'warning' : 'passed',
        details: checkType === 'secrets' ? 'No secrets or API keys detected' : undefined,
      };
      checks.push(result);

      setState((prev) => ({
        ...prev,
        safetyChecks: [
          ...checks,
          ...prev.safetyChecks.slice(checks.length).map(c => ({ ...c, status: 'pending' as const })),
        ],
      }));
    }

    setState((prev) => ({
      ...prev,
      isLoading: false,
      safetyChecks: checks,
    }));
  }, []);

  // Submit mint
  const submitMint = useCallback(async () => {
    setState((prev) => ({ ...prev, step: 'minting', isLoading: true, error: null }));

    try {
      // Simulate minting process
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // Create listing result
      const listing: Listing = {
        id: `listing-${Date.now()}`,
        seller_id: 'current-user',
        title: state.formData.title,
        description: state.formData.description,
        preview_uris: [],
        listing_type: state.formData.listing_type,
        artifact_ids: state.artifacts.map((a) => a.id),
        license_type: state.formData.license_type,
        price_amount: state.formData.price_amount,
        price_currency: state.formData.price_currency,
        creator_splits: state.formData.creator_splits,
        agent_provider_bps: state.formData.agent_provider_bps,
        platform_bps: PLATFORM_BPS,
        resale_royalty_bps: state.formData.resale_royalty_bps,
        provenance_summary: state.formData.provenance_summary,
        verification_tier: state.formData.verification_tier,
        trust_card: {
          created_by: state.artifacts.some((a) => a.creator_type === 'agent')
            ? 'ai_assisted'
            : 'human',
          models_used: [...new Set(state.artifacts.filter(a => a.creator_type === 'agent').map(a => a.creator_name))],
          reproducibility: 'partial',
          safety_checks: state.safetyChecks,
          verification_tier: state.formData.verification_tier,
        },
        receipt_hash: state.provenance?.receipt_hash ?? null,
        attestation_uid: state.formData.verification_tier !== 'L0'
          ? `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}`
          : null,
        solana_pda: state.formData.verification_tier === 'L3'
          ? `${Array.from({ length: 44 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz123456789'[Math.floor(Math.random() * 58)]).join('')}`
          : null,
        status: 'active',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      setState((prev) => ({
        ...prev,
        step: 'complete',
        isLoading: false,
        listing,
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        isLoading: false,
        error: 'Minting failed. Please try again.',
      }));
    }
  }, [state.formData, state.artifacts, state.provenance, state.safetyChecks]);

  // Reset
  const reset = useCallback(() => {
    setState(INITIAL_STATE);
  }, []);

  const actions: UseMintActions = {
    goToStep,
    nextStep,
    prevStep,
    setArtifacts,
    addArtifact,
    removeArtifact,
    updateFormData,
    setCreatorSplits,
    setAgentProviderBps,
    setResaleRoyaltyBps,
    loadProvenance,
    runSafetyChecks,
    submitMint,
    reset,
  };

  return [state, actions];
}
