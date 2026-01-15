/**
 * StudioContext - State management for studio accounts feature
 */

import React, {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useEffect,
  type ReactNode,
} from "react";

import type {
  StudioState,
  StudioAction,
  StudioUIState,
  Organization,
  Plan,
  PlanTier,
  BillingCycle,
  MemberRole,
  TeamMember,
  TeamInvite,
  UsageLimits,
  Invoice,
  PaymentMethod,
  AuditLogEntry,
  CreateOrganizationForm,
  InviteMemberForm,
  UpdateOrganizationForm,
} from "./types";
import { studioService } from "./studioService";

// ============================================================================
// Initial State
// ============================================================================

const initialUIState: StudioUIState = {
  activeView: "overview",
  showUpgradeModal: false,
  showInviteModal: false,
  showCreateOrgModal: false,
  selectedMemberId: null,
  selectedInvoiceId: null,
};

const initialState: StudioState = {
  organization: null,
  plans: [],
  usage: null,
  invoices: [],
  auditLog: [],
  paymentMethods: [],
  loading: {
    organization: false,
    plans: false,
    usage: false,
    invoices: false,
    auditLog: false,
    subscription: false,
    invite: false,
  },
  error: null,
  ui: initialUIState,
};

// ============================================================================
// Reducer
// ============================================================================

function studioReducer(state: StudioState, action: StudioAction): StudioState {
  switch (action.type) {
    case "SET_LOADING":
      return {
        ...state,
        loading: { ...state.loading, [action.payload.key]: action.payload.value },
      };

    case "SET_ERROR":
      return { ...state, error: action.payload };

    case "SET_ORGANIZATION":
      return { ...state, organization: action.payload };

    case "UPDATE_ORGANIZATION":
      if (!state.organization) return state;
      return {
        ...state,
        organization: { ...state.organization, ...action.payload },
      };

    case "SET_PLANS":
      return { ...state, plans: action.payload };

    case "SET_USAGE":
      return { ...state, usage: action.payload };

    case "SET_INVOICES":
      return { ...state, invoices: action.payload };

    case "SET_AUDIT_LOG":
      return { ...state, auditLog: action.payload };

    case "ADD_AUDIT_ENTRY":
      return { ...state, auditLog: [action.payload, ...state.auditLog] };

    case "SET_PAYMENT_METHODS":
      return { ...state, paymentMethods: action.payload };

    case "ADD_MEMBER":
      if (!state.organization) return state;
      return {
        ...state,
        organization: {
          ...state.organization,
          members: [...state.organization.members, action.payload],
        },
      };

    case "REMOVE_MEMBER":
      if (!state.organization) return state;
      return {
        ...state,
        organization: {
          ...state.organization,
          members: state.organization.members.filter((m) => m.id !== action.payload),
        },
      };

    case "UPDATE_MEMBER":
      if (!state.organization) return state;
      return {
        ...state,
        organization: {
          ...state.organization,
          members: state.organization.members.map((m) =>
            m.id === action.payload.memberId ? { ...m, ...action.payload.updates } : m
          ),
        },
      };

    case "ADD_INVITE":
      if (!state.organization) return state;
      return {
        ...state,
        organization: {
          ...state.organization,
          pendingInvites: [...state.organization.pendingInvites, action.payload],
        },
      };

    case "REMOVE_INVITE":
      if (!state.organization) return state;
      return {
        ...state,
        organization: {
          ...state.organization,
          pendingInvites: state.organization.pendingInvites.filter(
            (i) => i.id !== action.payload
          ),
        },
      };

    case "SET_SUBSCRIPTION":
      if (!state.organization) return state;
      return {
        ...state,
        organization: {
          ...state.organization,
          subscription: action.payload,
          plan: action.payload?.plan || "solo",
        },
      };

    case "SET_UI":
      return { ...state, ui: { ...state.ui, ...action.payload } };

    default:
      return state;
  }
}

// ============================================================================
// Context
// ============================================================================

interface StudioContextValue {
  state: StudioState;

  // Data fetching
  loadOrganization: () => Promise<void>;
  loadPlans: () => Promise<void>;
  loadUsage: () => Promise<void>;
  loadInvoices: () => Promise<void>;
  loadAuditLog: () => Promise<void>;
  loadPaymentMethods: () => Promise<void>;

  // Organization operations
  createOrganization: (form: CreateOrganizationForm) => Promise<Organization>;
  updateOrganization: (updates: UpdateOrganizationForm) => Promise<void>;
  switchOrganization: (orgId: string) => Promise<void>;

  // Team operations
  inviteMember: (form: InviteMemberForm) => Promise<TeamInvite>;
  acceptInvite: (inviteId: string) => Promise<TeamMember>;
  revokeInvite: (inviteId: string) => Promise<void>;
  updateMemberRole: (memberId: string, role: MemberRole) => Promise<void>;
  removeMember: (memberId: string) => Promise<void>;

  // Subscription operations
  upgradePlan: (plan: PlanTier, billingCycle: BillingCycle) => Promise<void>;
  cancelSubscription: (immediately?: boolean) => Promise<void>;

  // UI actions
  setActiveView: (view: StudioUIState["activeView"]) => void;
  openUpgradeModal: () => void;
  closeUpgradeModal: () => void;
  openInviteModal: () => void;
  closeInviteModal: () => void;

  // Helpers
  formatPrice: (cents: number) => string;
  getPlanByTier: (tier: PlanTier) => Plan | undefined;
  canUpgradeTo: (tier: PlanTier) => boolean;
  isFeatureAvailable: (feature: keyof Plan["features"]) => boolean;
}

const StudioContext = createContext<StudioContextValue | null>(null);

// ============================================================================
// Provider
// ============================================================================

interface StudioProviderProps {
  children: ReactNode;
}

export function StudioProvider({ children }: StudioProviderProps) {
  const [state, dispatch] = useReducer(studioReducer, initialState);

  // ---------------------------------------------------------------------------
  // Data Fetching
  // ---------------------------------------------------------------------------

  const loadOrganization = useCallback(async () => {
    dispatch({ type: "SET_LOADING", payload: { key: "organization", value: true } });
    dispatch({ type: "SET_ERROR", payload: null });

    try {
      const org = await studioService.getCurrentOrganization();
      dispatch({ type: "SET_ORGANIZATION", payload: org });
    } catch (err) {
      dispatch({
        type: "SET_ERROR",
        payload: err instanceof Error ? err.message : "Failed to load organization",
      });
    } finally {
      dispatch({ type: "SET_LOADING", payload: { key: "organization", value: false } });
    }
  }, []);

  const loadPlans = useCallback(async () => {
    dispatch({ type: "SET_LOADING", payload: { key: "plans", value: true } });

    try {
      const plans = await studioService.getPlans();
      dispatch({ type: "SET_PLANS", payload: plans });
    } catch (err) {
      console.error("Failed to load plans:", err);
    } finally {
      dispatch({ type: "SET_LOADING", payload: { key: "plans", value: false } });
    }
  }, []);

  const loadUsage = useCallback(async () => {
    if (!state.organization) return;

    dispatch({ type: "SET_LOADING", payload: { key: "usage", value: true } });

    try {
      const usage = await studioService.getUsage(state.organization.id);
      dispatch({ type: "SET_USAGE", payload: usage });
    } catch (err) {
      console.error("Failed to load usage:", err);
    } finally {
      dispatch({ type: "SET_LOADING", payload: { key: "usage", value: false } });
    }
  }, [state.organization]);

  const loadInvoices = useCallback(async () => {
    if (!state.organization) return;

    dispatch({ type: "SET_LOADING", payload: { key: "invoices", value: true } });

    try {
      const invoices = await studioService.getInvoices(state.organization.id);
      dispatch({ type: "SET_INVOICES", payload: invoices });
    } catch (err) {
      console.error("Failed to load invoices:", err);
    } finally {
      dispatch({ type: "SET_LOADING", payload: { key: "invoices", value: false } });
    }
  }, [state.organization]);

  const loadAuditLog = useCallback(async () => {
    if (!state.organization) return;

    dispatch({ type: "SET_LOADING", payload: { key: "auditLog", value: true } });

    try {
      const auditLog = await studioService.getAuditLog(state.organization.id);
      dispatch({ type: "SET_AUDIT_LOG", payload: auditLog });
    } catch (err) {
      console.error("Failed to load audit log:", err);
    } finally {
      dispatch({ type: "SET_LOADING", payload: { key: "auditLog", value: false } });
    }
  }, [state.organization]);

  const loadPaymentMethods = useCallback(async () => {
    if (!state.organization) return;

    try {
      const methods = await studioService.getPaymentMethods(state.organization.id);
      dispatch({ type: "SET_PAYMENT_METHODS", payload: methods });
    } catch (err) {
      console.error("Failed to load payment methods:", err);
    }
  }, [state.organization]);

  // ---------------------------------------------------------------------------
  // Organization Operations
  // ---------------------------------------------------------------------------

  const createOrganization = useCallback(
    async (form: CreateOrganizationForm): Promise<Organization> => {
      dispatch({ type: "SET_LOADING", payload: { key: "organization", value: true } });

      try {
        const org = await studioService.createOrganization(form);
        dispatch({ type: "SET_ORGANIZATION", payload: org });
        dispatch({ type: "SET_UI", payload: { showCreateOrgModal: false } });
        return org;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to create organization";
        dispatch({ type: "SET_ERROR", payload: message });
        throw err;
      } finally {
        dispatch({ type: "SET_LOADING", payload: { key: "organization", value: false } });
      }
    },
    []
  );

  const updateOrganization = useCallback(
    async (updates: UpdateOrganizationForm): Promise<void> => {
      if (!state.organization) return;

      try {
        const org = await studioService.updateOrganization(state.organization.id, updates);
        dispatch({ type: "SET_ORGANIZATION", payload: org });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to update organization";
        dispatch({ type: "SET_ERROR", payload: message });
        throw err;
      }
    },
    [state.organization]
  );

  const switchOrganization = useCallback(async (orgId: string): Promise<void> => {
    dispatch({ type: "SET_LOADING", payload: { key: "organization", value: true } });

    try {
      const org = await studioService.switchOrganization(orgId);
      dispatch({ type: "SET_ORGANIZATION", payload: org });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to switch organization";
      dispatch({ type: "SET_ERROR", payload: message });
      throw err;
    } finally {
      dispatch({ type: "SET_LOADING", payload: { key: "organization", value: false } });
    }
  }, []);

  // ---------------------------------------------------------------------------
  // Team Operations
  // ---------------------------------------------------------------------------

  const inviteMember = useCallback(
    async (form: InviteMemberForm): Promise<TeamInvite> => {
      if (!state.organization) throw new Error("No organization");

      dispatch({ type: "SET_LOADING", payload: { key: "invite", value: true } });

      try {
        const invite = await studioService.inviteMember(state.organization.id, form);
        dispatch({ type: "ADD_INVITE", payload: invite });
        dispatch({ type: "SET_UI", payload: { showInviteModal: false } });
        return invite;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to send invite";
        dispatch({ type: "SET_ERROR", payload: message });
        throw err;
      } finally {
        dispatch({ type: "SET_LOADING", payload: { key: "invite", value: false } });
      }
    },
    [state.organization]
  );

  const acceptInvite = useCallback(async (inviteId: string): Promise<TeamMember> => {
    try {
      const member = await studioService.acceptInvite(inviteId);
      dispatch({ type: "ADD_MEMBER", payload: member });
      return member;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to accept invite";
      dispatch({ type: "SET_ERROR", payload: message });
      throw err;
    }
  }, []);

  const revokeInvite = useCallback(
    async (inviteId: string): Promise<void> => {
      if (!state.organization) return;

      try {
        await studioService.revokeInvite(state.organization.id, inviteId);
        dispatch({ type: "REMOVE_INVITE", payload: inviteId });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to revoke invite";
        dispatch({ type: "SET_ERROR", payload: message });
        throw err;
      }
    },
    [state.organization]
  );

  const updateMemberRole = useCallback(
    async (memberId: string, role: MemberRole): Promise<void> => {
      if (!state.organization) return;

      try {
        const member = await studioService.updateMemberRole(
          state.organization.id,
          memberId,
          role
        );
        dispatch({ type: "UPDATE_MEMBER", payload: { memberId, updates: { role: member.role } } });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to update member role";
        dispatch({ type: "SET_ERROR", payload: message });
        throw err;
      }
    },
    [state.organization]
  );

  const removeMember = useCallback(
    async (memberId: string): Promise<void> => {
      if (!state.organization) return;

      try {
        await studioService.removeMember(state.organization.id, memberId);
        dispatch({ type: "REMOVE_MEMBER", payload: memberId });
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to remove member";
        dispatch({ type: "SET_ERROR", payload: message });
        throw err;
      }
    },
    [state.organization]
  );

  // ---------------------------------------------------------------------------
  // Subscription Operations
  // ---------------------------------------------------------------------------

  const upgradePlan = useCallback(
    async (plan: PlanTier, billingCycle: BillingCycle): Promise<void> => {
      if (!state.organization) return;

      dispatch({ type: "SET_LOADING", payload: { key: "subscription", value: true } });

      try {
        const subscription = await studioService.upgradeSubscription(state.organization.id, {
          plan,
          billingCycle,
        });
        dispatch({ type: "SET_SUBSCRIPTION", payload: subscription });
        dispatch({ type: "SET_UI", payload: { showUpgradeModal: false } });

        // Reload usage after upgrade
        loadUsage();
        loadInvoices();
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to upgrade plan";
        dispatch({ type: "SET_ERROR", payload: message });
        throw err;
      } finally {
        dispatch({ type: "SET_LOADING", payload: { key: "subscription", value: false } });
      }
    },
    [state.organization, loadUsage, loadInvoices]
  );

  const cancelSubscription = useCallback(
    async (immediately = false): Promise<void> => {
      if (!state.organization) return;

      dispatch({ type: "SET_LOADING", payload: { key: "subscription", value: true } });

      try {
        const subscription = await studioService.cancelSubscription(
          state.organization.id,
          immediately
        );
        dispatch({ type: "SET_SUBSCRIPTION", payload: subscription });

        if (immediately) {
          // Reload organization to reflect plan downgrade
          loadOrganization();
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to cancel subscription";
        dispatch({ type: "SET_ERROR", payload: message });
        throw err;
      } finally {
        dispatch({ type: "SET_LOADING", payload: { key: "subscription", value: false } });
      }
    },
    [state.organization, loadOrganization]
  );

  // ---------------------------------------------------------------------------
  // UI Actions
  // ---------------------------------------------------------------------------

  const setActiveView = useCallback((view: StudioUIState["activeView"]) => {
    dispatch({ type: "SET_UI", payload: { activeView: view } });
  }, []);

  const openUpgradeModal = useCallback(() => {
    dispatch({ type: "SET_UI", payload: { showUpgradeModal: true } });
  }, []);

  const closeUpgradeModal = useCallback(() => {
    dispatch({ type: "SET_UI", payload: { showUpgradeModal: false } });
  }, []);

  const openInviteModal = useCallback(() => {
    dispatch({ type: "SET_UI", payload: { showInviteModal: true } });
  }, []);

  const closeInviteModal = useCallback(() => {
    dispatch({ type: "SET_UI", payload: { showInviteModal: false } });
  }, []);

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  const formatPrice = useCallback((cents: number): string => {
    return `$${(cents / 100).toFixed(2)}`;
  }, []);

  const getPlanByTier = useCallback(
    (tier: PlanTier): Plan | undefined => {
      return state.plans.find((p) => p.tier === tier);
    },
    [state.plans]
  );

  const canUpgradeTo = useCallback(
    (tier: PlanTier): boolean => {
      const currentTier = state.organization?.plan || "solo";
      const tierOrder: PlanTier[] = ["solo", "pro", "studio", "enterprise"];
      return tierOrder.indexOf(tier) > tierOrder.indexOf(currentTier);
    },
    [state.organization?.plan]
  );

  const isFeatureAvailable = useCallback(
    (feature: keyof Plan["features"]): boolean => {
      const currentTier = state.organization?.plan || "solo";
      const plan = state.plans.find((p) => p.tier === currentTier);
      return plan?.features[feature] === true || (typeof plan?.features[feature] === "number" && plan.features[feature] !== 0);
    },
    [state.organization?.plan, state.plans]
  );

  // ---------------------------------------------------------------------------
  // Initial Load
  // ---------------------------------------------------------------------------

  useEffect(() => {
    loadOrganization();
    loadPlans();
  }, [loadOrganization, loadPlans]);

  // Load dependent data when organization changes
  useEffect(() => {
    if (state.organization) {
      loadUsage();
      loadPaymentMethods();
    }
  }, [state.organization, loadUsage, loadPaymentMethods]);

  // ---------------------------------------------------------------------------
  // Context Value
  // ---------------------------------------------------------------------------

  const value: StudioContextValue = {
    state,
    loadOrganization,
    loadPlans,
    loadUsage,
    loadInvoices,
    loadAuditLog,
    loadPaymentMethods,
    createOrganization,
    updateOrganization,
    switchOrganization,
    inviteMember,
    acceptInvite,
    revokeInvite,
    updateMemberRole,
    removeMember,
    upgradePlan,
    cancelSubscription,
    setActiveView,
    openUpgradeModal,
    closeUpgradeModal,
    openInviteModal,
    closeInviteModal,
    formatPrice,
    getPlanByTier,
    canUpgradeTo,
    isFeatureAvailable,
  };

  return (
    <StudioContext.Provider value={value}>{children}</StudioContext.Provider>
  );
}

// ============================================================================
// Hook
// ============================================================================

export function useStudio(): StudioContextValue {
  const context = useContext(StudioContext);
  if (!context) {
    throw new Error("useStudio must be used within a StudioProvider");
  }
  return context;
}

/** Safe version that returns null when outside provider */
export function useStudioSafe(): StudioContextValue | null {
  return useContext(StudioContext);
}
