/**
 * Studio Accounts Types - MVP #4
 *
 * Organization management, subscriptions, and team collaboration
 */

// ============================================================================
// Plan & Subscription Types
// ============================================================================

export type PlanTier = "solo" | "pro" | "studio" | "enterprise";
export type BillingCycle = "monthly" | "annual";
export type SubscriptionStatus = "active" | "past_due" | "cancelled" | "trialing" | "incomplete";

export interface PlanFeatures {
  maxRealms: number;
  maxWorkcells: number;
  maxTeamMembers: number;
  privateVerifiers: boolean;
  priorityRouting: boolean;
  ssoEnabled: boolean;
  auditLogs: boolean;
  customThemes: boolean;
  dedicatedSupport: boolean;
  apiAccess: boolean;
  advancedAnalytics: boolean;
}

export interface Plan {
  tier: PlanTier;
  displayName: string;
  description: string;
  monthlyPriceCents: number;
  annualPriceCents: number;
  features: PlanFeatures;
  highlighted?: boolean;
  badge?: string;
}

export interface Subscription {
  id: string;
  organizationId: string;
  plan: PlanTier;
  status: SubscriptionStatus;
  billingCycle: BillingCycle;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  stripeSubscriptionId?: string;
  stripeCustomerId?: string;
  trialEndsAt?: string;
}

// ============================================================================
// Organization Types
// ============================================================================

export type MemberRole = "owner" | "admin" | "member" | "viewer";
export type InviteStatus = "pending" | "accepted" | "expired" | "revoked";

export interface TeamMember {
  id: string;
  userId: string;
  email: string;
  displayName: string;
  avatarUrl?: string;
  role: MemberRole;
  joinedAt: string;
  lastActiveAt?: string;
}

export interface TeamInvite {
  id: string;
  organizationId: string;
  email: string;
  role: MemberRole;
  status: InviteStatus;
  invitedBy: string;
  invitedAt: string;
  expiresAt: string;
  acceptedAt?: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  avatarUrl?: string;
  plan: PlanTier;
  ownerId: string;
  members: TeamMember[];
  pendingInvites: TeamInvite[];
  subscription: Subscription | null;
  realms: string[];
  workcellCount: number;
  createdAt: string;
  updatedAt: string;
  settings: OrganizationSettings;
}

export interface OrganizationSettings {
  defaultRole: MemberRole;
  allowMemberInvites: boolean;
  requireTwoFactor: boolean;
  domainRestriction?: string;
  ssoProvider?: string;
  ssoConfig?: Record<string, unknown>;
}

// ============================================================================
// Usage & Limits Types
// ============================================================================

export interface UsageLimits {
  realms: { used: number; limit: number };
  workcells: { used: number; limit: number };
  teamMembers: { used: number; limit: number };
  storage: { usedBytes: number; limitBytes: number };
  computeHours: { used: number; limit: number };
  compute: {
    currentPeriodMinutes: number;
    totalMinutes: number;
    currentPeriodCostCents: number;
  };
  apiCalls: {
    currentPeriod: number;
    total: number;
  };
}

// Alias for export compatibility
export type OrganizationUsage = UsageLimits;

export interface UsageAlert {
  id: string;
  type: "warning" | "critical";
  resource: keyof UsageLimits;
  message: string;
  threshold: number;
  currentUsage: number;
  createdAt: string;
}

// ============================================================================
// Billing Types
// ============================================================================

export interface PaymentMethod {
  id: string;
  type: "card" | "bank_account";
  brand?: string;
  last4: string;
  expiryMonth?: number;
  expiryYear?: number;
  isDefault: boolean;
}

export interface Invoice {
  id: string;
  organizationId: string;
  amountCents: number;
  currency: string;
  status: "draft" | "open" | "paid" | "void" | "uncollectible";
  periodStart: string;
  periodEnd: string;
  paidAt?: string;
  invoiceUrl?: string;
  invoicePdf?: string;
  lineItems: InvoiceLineItem[];
}

export interface InvoiceLineItem {
  description: string;
  quantity: number;
  unitAmountCents: number;
  amountCents: number;
}

// ============================================================================
// Activity & Audit Types
// ============================================================================

export interface AuditLogEntry {
  id: string;
  organizationId: string;
  actorId: string;
  actorEmail: string;
  action: AuditAction;
  resourceType: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  timestamp: string;
}

export type AuditAction =
  | "member.invited"
  | "member.joined"
  | "member.removed"
  | "member.role_changed"
  | "subscription.created"
  | "subscription.upgraded"
  | "subscription.downgraded"
  | "subscription.cancelled"
  | "settings.updated"
  | "realm.created"
  | "realm.deleted"
  | "api_key.created"
  | "api_key.revoked";

// ============================================================================
// Form & UI Types
// ============================================================================

export interface CreateOrganizationForm {
  name: string;
  slug: string;
}

export interface InviteMemberForm {
  email: string;
  role: MemberRole;
  message?: string;
}

export interface UpdateOrganizationForm {
  name?: string;
  avatarUrl?: string;
  settings?: Partial<OrganizationSettings>;
}

export interface UpgradeForm {
  plan: PlanTier;
  billingCycle: BillingCycle;
  paymentMethodId?: string;
}

export type StudioView =
  | "overview"
  | "team"
  | "billing"
  | "usage"
  | "settings"
  | "audit";

export interface StudioUIState {
  activeView: StudioView;
  showUpgradeModal: boolean;
  showInviteModal: boolean;
  showCreateOrgModal: boolean;
  selectedMemberId: string | null;
  selectedInvoiceId: string | null;
}

// ============================================================================
// Context State
// ============================================================================

export interface StudioState {
  organization: Organization | null;
  plans: Plan[];
  usage: UsageLimits | null;
  invoices: Invoice[];
  auditLog: AuditLogEntry[];
  paymentMethods: PaymentMethod[];
  loading: {
    organization: boolean;
    plans: boolean;
    usage: boolean;
    invoices: boolean;
    auditLog: boolean;
    subscription: boolean;
    invite: boolean;
  };
  error: string | null;
  ui: StudioUIState;
}

// ============================================================================
// Action Types
// ============================================================================

export type StudioAction =
  | { type: "SET_LOADING"; payload: { key: keyof StudioState["loading"]; value: boolean } }
  | { type: "SET_ERROR"; payload: string | null }
  | { type: "SET_ORGANIZATION"; payload: Organization | null }
  | { type: "UPDATE_ORGANIZATION"; payload: Partial<Organization> }
  | { type: "SET_PLANS"; payload: Plan[] }
  | { type: "SET_USAGE"; payload: UsageLimits }
  | { type: "SET_INVOICES"; payload: Invoice[] }
  | { type: "SET_AUDIT_LOG"; payload: AuditLogEntry[] }
  | { type: "ADD_AUDIT_ENTRY"; payload: AuditLogEntry }
  | { type: "SET_PAYMENT_METHODS"; payload: PaymentMethod[] }
  | { type: "ADD_MEMBER"; payload: TeamMember }
  | { type: "REMOVE_MEMBER"; payload: string }
  | { type: "UPDATE_MEMBER"; payload: { memberId: string; updates: Partial<TeamMember> } }
  | { type: "ADD_INVITE"; payload: TeamInvite }
  | { type: "REMOVE_INVITE"; payload: string }
  | { type: "SET_SUBSCRIPTION"; payload: Subscription | null }
  | { type: "SET_UI"; payload: Partial<StudioUIState> };
