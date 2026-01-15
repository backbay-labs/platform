/**
 * Studio Service - Mock backend for organization and subscription management
 *
 * Handles organizations, team members, subscriptions, and billing.
 * Uses localStorage for persistence in development.
 */

import type {
  Organization,
  TeamMember,
  TeamInvite,
  Subscription,
  Plan,
  PlanTier,
  BillingCycle,
  MemberRole,
  UsageLimits,
  Invoice,
  PaymentMethod,
  AuditLogEntry,
  AuditAction,
  CreateOrganizationForm,
  InviteMemberForm,
  UpdateOrganizationForm,
  UpgradeForm,
} from "./types";

// ============================================================================
// Constants
// ============================================================================

const STORAGE_KEY = "cyntra_studio";

const PLANS: Plan[] = [
  {
    tier: "solo",
    displayName: "Solo",
    description: "Perfect for individual creators and hobbyists",
    monthlyPriceCents: 0,
    annualPriceCents: 0,
    features: {
      maxRealms: 1,
      maxWorkcells: 1,
      maxTeamMembers: 1,
      privateVerifiers: false,
      priorityRouting: false,
      ssoEnabled: false,
      auditLogs: false,
      customThemes: false,
      dedicatedSupport: false,
      apiAccess: false,
      advancedAnalytics: false,
    },
  },
  {
    tier: "pro",
    displayName: "Pro",
    description: "For professional creators and small teams",
    monthlyPriceCents: 2900,
    annualPriceCents: 29000,
    highlighted: true,
    badge: "Popular",
    features: {
      maxRealms: 3,
      maxWorkcells: 5,
      maxTeamMembers: 5,
      privateVerifiers: true,
      priorityRouting: true,
      ssoEnabled: false,
      auditLogs: false,
      customThemes: true,
      dedicatedSupport: false,
      apiAccess: true,
      advancedAnalytics: false,
    },
  },
  {
    tier: "studio",
    displayName: "Studio",
    description: "For growing studios and collaborative teams",
    monthlyPriceCents: 9900,
    annualPriceCents: 99000,
    features: {
      maxRealms: -1, // unlimited
      maxWorkcells: 20,
      maxTeamMembers: 25,
      privateVerifiers: true,
      priorityRouting: true,
      ssoEnabled: true,
      auditLogs: true,
      customThemes: true,
      dedicatedSupport: false,
      apiAccess: true,
      advancedAnalytics: true,
    },
  },
  {
    tier: "enterprise",
    displayName: "Enterprise",
    description: "Custom solutions for large organizations",
    monthlyPriceCents: 49900,
    annualPriceCents: 499000,
    features: {
      maxRealms: -1,
      maxWorkcells: -1,
      maxTeamMembers: -1,
      privateVerifiers: true,
      priorityRouting: true,
      ssoEnabled: true,
      auditLogs: true,
      customThemes: true,
      dedicatedSupport: true,
      apiAccess: true,
      advancedAnalytics: true,
    },
  },
];

// ============================================================================
// Helpers
// ============================================================================

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface StoredData {
  organizations: Organization[];
  currentOrgId: string | null;
  auditLog: AuditLogEntry[];
  invoices: Invoice[];
}

function loadData(): StoredData {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch {
    // Ignore parse errors
  }
  return {
    organizations: [],
    currentOrgId: null,
    auditLog: [],
    invoices: [],
  };
}

function saveData(data: StoredData): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

// ============================================================================
// Service Implementation
// ============================================================================

class StudioService {
  // ---------------------------------------------------------------------------
  // Plans
  // ---------------------------------------------------------------------------

  async getPlans(): Promise<Plan[]> {
    await delay(100);
    return PLANS;
  }

  async getPlan(tier: PlanTier): Promise<Plan | null> {
    await delay(50);
    return PLANS.find((p) => p.tier === tier) || null;
  }

  // ---------------------------------------------------------------------------
  // Organizations
  // ---------------------------------------------------------------------------

  async getCurrentOrganization(): Promise<Organization | null> {
    await delay(150);
    const data = loadData();

    if (!data.currentOrgId) {
      // Create default organization for new users
      const defaultOrg = await this.createOrganization({
        name: "My Studio",
        slug: "my-studio",
      });
      return defaultOrg;
    }

    return data.organizations.find((o) => o.id === data.currentOrgId) || null;
  }

  async createOrganization(form: CreateOrganizationForm): Promise<Organization> {
    await delay(200);

    const now = new Date().toISOString();
    const userId = "user_dev_001";

    const org: Organization = {
      id: generateId("org"),
      name: form.name,
      slug: form.slug.toLowerCase().replace(/[^a-z0-9-]/g, "-"),
      plan: "solo",
      ownerId: userId,
      members: [
        {
          id: generateId("member"),
          userId,
          email: "dev@cyntra.io",
          displayName: "Developer",
          role: "owner",
          joinedAt: now,
          lastActiveAt: now,
        },
      ],
      pendingInvites: [],
      subscription: null,
      realms: [],
      workcellCount: 0,
      createdAt: now,
      updatedAt: now,
      settings: {
        defaultRole: "member",
        allowMemberInvites: false,
        requireTwoFactor: false,
      },
    };

    const data = loadData();
    data.organizations.push(org);
    data.currentOrgId = org.id;
    saveData(data);

    await this.addAuditEntry(org.id, userId, "realm.created", "organization", org.id);

    return org;
  }

  async updateOrganization(
    orgId: string,
    updates: UpdateOrganizationForm
  ): Promise<Organization> {
    await delay(150);

    const data = loadData();
    const index = data.organizations.findIndex((o) => o.id === orgId);

    if (index === -1) {
      throw new Error("Organization not found");
    }

    const org = data.organizations[index];

    if (updates.name) org.name = updates.name;
    if (updates.avatarUrl !== undefined) org.avatarUrl = updates.avatarUrl;
    if (updates.settings) org.settings = { ...org.settings, ...updates.settings };
    org.updatedAt = new Date().toISOString();

    data.organizations[index] = org;
    saveData(data);

    await this.addAuditEntry(orgId, org.ownerId, "settings.updated", "organization", orgId);

    return org;
  }

  async switchOrganization(orgId: string): Promise<Organization> {
    await delay(100);

    const data = loadData();
    const org = data.organizations.find((o) => o.id === orgId);

    if (!org) {
      throw new Error("Organization not found");
    }

    data.currentOrgId = orgId;
    saveData(data);

    return org;
  }

  // ---------------------------------------------------------------------------
  // Team Members
  // ---------------------------------------------------------------------------

  async inviteMember(orgId: string, form: InviteMemberForm): Promise<TeamInvite> {
    await delay(200);

    const data = loadData();
    const orgIndex = data.organizations.findIndex((o) => o.id === orgId);

    if (orgIndex === -1) {
      throw new Error("Organization not found");
    }

    const org = data.organizations[orgIndex];
    const plan = PLANS.find((p) => p.tier === org.plan);

    // Check member limit
    const totalMembers = org.members.length + org.pendingInvites.filter((i) => i.status === "pending").length;
    if (plan && plan.features.maxTeamMembers > 0 && totalMembers >= plan.features.maxTeamMembers) {
      throw new Error(`Team member limit reached for ${plan.displayName} plan`);
    }

    // Check for existing invite or member
    if (org.members.some((m) => m.email === form.email)) {
      throw new Error("User is already a member");
    }
    if (org.pendingInvites.some((i) => i.email === form.email && i.status === "pending")) {
      throw new Error("Invite already pending for this email");
    }

    const now = new Date();
    const invite: TeamInvite = {
      id: generateId("invite"),
      organizationId: orgId,
      email: form.email,
      role: form.role,
      status: "pending",
      invitedBy: org.ownerId,
      invitedAt: now.toISOString(),
      expiresAt: addDays(now, 7).toISOString(),
    };

    org.pendingInvites.push(invite);
    org.updatedAt = now.toISOString();
    data.organizations[orgIndex] = org;
    saveData(data);

    await this.addAuditEntry(orgId, org.ownerId, "member.invited", "invite", invite.id, {
      email: form.email,
      role: form.role,
    });

    return invite;
  }

  async acceptInvite(inviteId: string): Promise<TeamMember> {
    await delay(200);

    const data = loadData();
    let targetOrg: Organization | null = null;
    let inviteIndex = -1;

    for (const org of data.organizations) {
      const idx = org.pendingInvites.findIndex((i) => i.id === inviteId);
      if (idx !== -1) {
        targetOrg = org;
        inviteIndex = idx;
        break;
      }
    }

    if (!targetOrg || inviteIndex === -1) {
      throw new Error("Invite not found");
    }

    const invite = targetOrg.pendingInvites[inviteIndex];

    if (invite.status !== "pending") {
      throw new Error("Invite is no longer valid");
    }

    if (new Date(invite.expiresAt) < new Date()) {
      invite.status = "expired";
      saveData(data);
      throw new Error("Invite has expired");
    }

    const now = new Date().toISOString();
    const newMember: TeamMember = {
      id: generateId("member"),
      userId: generateId("user"),
      email: invite.email,
      displayName: invite.email.split("@")[0],
      role: invite.role,
      joinedAt: now,
      lastActiveAt: now,
    };

    invite.status = "accepted";
    invite.acceptedAt = now;
    targetOrg.members.push(newMember);
    targetOrg.updatedAt = now;

    const orgIndex = data.organizations.findIndex((o) => o.id === targetOrg!.id);
    data.organizations[orgIndex] = targetOrg;
    saveData(data);

    await this.addAuditEntry(targetOrg.id, newMember.userId, "member.joined", "member", newMember.id);

    return newMember;
  }

  async revokeInvite(orgId: string, inviteId: string): Promise<void> {
    await delay(100);

    const data = loadData();
    const orgIndex = data.organizations.findIndex((o) => o.id === orgId);

    if (orgIndex === -1) {
      throw new Error("Organization not found");
    }

    const org = data.organizations[orgIndex];
    const inviteIndex = org.pendingInvites.findIndex((i) => i.id === inviteId);

    if (inviteIndex === -1) {
      throw new Error("Invite not found");
    }

    org.pendingInvites[inviteIndex].status = "revoked";
    org.updatedAt = new Date().toISOString();
    data.organizations[orgIndex] = org;
    saveData(data);
  }

  async updateMemberRole(
    orgId: string,
    memberId: string,
    newRole: MemberRole
  ): Promise<TeamMember> {
    await delay(150);

    const data = loadData();
    const orgIndex = data.organizations.findIndex((o) => o.id === orgId);

    if (orgIndex === -1) {
      throw new Error("Organization not found");
    }

    const org = data.organizations[orgIndex];
    const memberIndex = org.members.findIndex((m) => m.id === memberId);

    if (memberIndex === -1) {
      throw new Error("Member not found");
    }

    const member = org.members[memberIndex];

    if (member.role === "owner") {
      throw new Error("Cannot change owner role");
    }

    const oldRole = member.role;
    member.role = newRole;
    org.updatedAt = new Date().toISOString();
    data.organizations[orgIndex] = org;
    saveData(data);

    await this.addAuditEntry(orgId, org.ownerId, "member.role_changed", "member", memberId, {
      oldRole,
      newRole,
    });

    return member;
  }

  async removeMember(orgId: string, memberId: string): Promise<void> {
    await delay(150);

    const data = loadData();
    const orgIndex = data.organizations.findIndex((o) => o.id === orgId);

    if (orgIndex === -1) {
      throw new Error("Organization not found");
    }

    const org = data.organizations[orgIndex];
    const memberIndex = org.members.findIndex((m) => m.id === memberId);

    if (memberIndex === -1) {
      throw new Error("Member not found");
    }

    const member = org.members[memberIndex];

    if (member.role === "owner") {
      throw new Error("Cannot remove owner");
    }

    org.members.splice(memberIndex, 1);
    org.updatedAt = new Date().toISOString();
    data.organizations[orgIndex] = org;
    saveData(data);

    await this.addAuditEntry(orgId, org.ownerId, "member.removed", "member", memberId, {
      email: member.email,
    });
  }

  // ---------------------------------------------------------------------------
  // Subscriptions
  // ---------------------------------------------------------------------------

  async upgradeSubscription(orgId: string, form: UpgradeForm): Promise<Subscription> {
    await delay(500);

    const data = loadData();
    const orgIndex = data.organizations.findIndex((o) => o.id === orgId);

    if (orgIndex === -1) {
      throw new Error("Organization not found");
    }

    const org = data.organizations[orgIndex];
    const plan = PLANS.find((p) => p.tier === form.plan);

    if (!plan) {
      throw new Error("Invalid plan");
    }

    const now = new Date();
    const periodEnd = form.billingCycle === "annual"
      ? addDays(now, 365)
      : addDays(now, 30);

    const subscription: Subscription = {
      id: generateId("sub"),
      organizationId: orgId,
      plan: form.plan,
      status: "active",
      billingCycle: form.billingCycle,
      currentPeriodStart: now.toISOString(),
      currentPeriodEnd: periodEnd.toISOString(),
      cancelAtPeriodEnd: false,
      stripeSubscriptionId: `sub_mock_${Date.now()}`,
      stripeCustomerId: `cus_mock_${Date.now()}`,
    };

    const wasUpgrade = PLANS.findIndex((p) => p.tier === org.plan) <
      PLANS.findIndex((p) => p.tier === form.plan);

    org.subscription = subscription;
    org.plan = form.plan;
    org.updatedAt = now.toISOString();
    data.organizations[orgIndex] = org;

    // Create invoice
    const invoice = this.createInvoice(org, plan, form.billingCycle);
    data.invoices.push(invoice);

    saveData(data);

    await this.addAuditEntry(
      orgId,
      org.ownerId,
      wasUpgrade ? "subscription.upgraded" : "subscription.created",
      "subscription",
      subscription.id,
      { plan: form.plan, billingCycle: form.billingCycle }
    );

    return subscription;
  }

  async cancelSubscription(orgId: string, immediately = false): Promise<Subscription> {
    await delay(300);

    const data = loadData();
    const orgIndex = data.organizations.findIndex((o) => o.id === orgId);

    if (orgIndex === -1) {
      throw new Error("Organization not found");
    }

    const org = data.organizations[orgIndex];

    if (!org.subscription) {
      throw new Error("No active subscription");
    }

    if (immediately) {
      org.subscription.status = "cancelled";
      org.plan = "solo";
    } else {
      org.subscription.cancelAtPeriodEnd = true;
    }

    org.updatedAt = new Date().toISOString();
    data.organizations[orgIndex] = org;
    saveData(data);

    await this.addAuditEntry(orgId, org.ownerId, "subscription.cancelled", "subscription", org.subscription.id);

    return org.subscription;
  }

  // ---------------------------------------------------------------------------
  // Usage
  // ---------------------------------------------------------------------------

  async getUsage(orgId: string): Promise<UsageLimits> {
    await delay(100);

    const data = loadData();
    const org = data.organizations.find((o) => o.id === orgId);

    if (!org) {
      throw new Error("Organization not found");
    }

    const plan = PLANS.find((p) => p.tier === org.plan);
    const features = plan?.features || PLANS[0].features;

    return {
      realms: {
        used: org.realms.length,
        limit: features.maxRealms === -1 ? Infinity : features.maxRealms,
      },
      workcells: {
        used: org.workcellCount,
        limit: features.maxWorkcells === -1 ? Infinity : features.maxWorkcells,
      },
      teamMembers: {
        used: org.members.length,
        limit: features.maxTeamMembers === -1 ? Infinity : features.maxTeamMembers,
      },
      storage: {
        usedBytes: Math.floor(Math.random() * 1024 * 1024 * 500), // Mock: up to 500MB
        limitBytes: 10 * 1024 * 1024 * 1024, // 10GB
      },
      computeHours: {
        used: Math.floor(Math.random() * 50),
        limit: org.plan === "solo" ? 10 : org.plan === "pro" ? 100 : Infinity,
      },
      compute: {
        currentPeriodMinutes: Math.floor(Math.random() * 500),
        totalMinutes: Math.floor(Math.random() * 5000) + 500,
        currentPeriodCostCents: Math.floor(Math.random() * 5000),
      },
      apiCalls: {
        currentPeriod: Math.floor(Math.random() * 10000),
        total: Math.floor(Math.random() * 100000) + 10000,
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Billing
  // ---------------------------------------------------------------------------

  async getInvoices(orgId: string): Promise<Invoice[]> {
    await delay(100);

    const data = loadData();
    return data.invoices
      .filter((i) => i.organizationId === orgId)
      .sort((a, b) => new Date(b.periodStart).getTime() - new Date(a.periodStart).getTime());
  }

  async getPaymentMethods(orgId: string): Promise<PaymentMethod[]> {
    await delay(100);

    // Return mock payment method if organization has subscription
    const data = loadData();
    const org = data.organizations.find((o) => o.id === orgId);

    if (org?.subscription) {
      return [
        {
          id: "pm_mock_001",
          type: "card",
          brand: "visa",
          last4: "4242",
          expiryMonth: 12,
          expiryYear: 2027,
          isDefault: true,
        },
      ];
    }

    return [];
  }

  private createInvoice(org: Organization, plan: Plan, billingCycle: BillingCycle): Invoice {
    const now = new Date();
    const periodEnd = billingCycle === "annual"
      ? addDays(now, 365)
      : addDays(now, 30);

    const amount = billingCycle === "annual" ? plan.annualPriceCents : plan.monthlyPriceCents;

    return {
      id: generateId("inv"),
      organizationId: org.id,
      amountCents: amount,
      currency: "usd",
      status: "paid",
      periodStart: now.toISOString(),
      periodEnd: periodEnd.toISOString(),
      paidAt: now.toISOString(),
      invoiceUrl: `https://cyntra.io/invoices/${generateId("inv")}`,
      lineItems: [
        {
          description: `${plan.displayName} Plan (${billingCycle})`,
          quantity: 1,
          unitAmountCents: amount,
          amountCents: amount,
        },
      ],
    };
  }

  // ---------------------------------------------------------------------------
  // Audit Log
  // ---------------------------------------------------------------------------

  async getAuditLog(orgId: string, limit = 50): Promise<AuditLogEntry[]> {
    await delay(100);

    const data = loadData();
    return data.auditLog
      .filter((e) => e.organizationId === orgId)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, limit);
  }

  private async addAuditEntry(
    orgId: string,
    actorId: string,
    action: AuditAction,
    resourceType: string,
    resourceId?: string,
    metadata?: Record<string, unknown>
  ): Promise<void> {
    const data = loadData();
    const org = data.organizations.find((o) => o.id === orgId);
    const actor = org?.members.find((m) => m.userId === actorId);

    const entry: AuditLogEntry = {
      id: generateId("audit"),
      organizationId: orgId,
      actorId,
      actorEmail: actor?.email || "unknown",
      action,
      resourceType,
      resourceId,
      metadata,
      timestamp: new Date().toISOString(),
    };

    data.auditLog.push(entry);
    saveData(data);
  }
}

export const studioService = new StudioService();
