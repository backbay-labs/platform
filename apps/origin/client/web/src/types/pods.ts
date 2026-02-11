import type { GliaWorkspaceState } from "@/compat/oos-stubs";

export type PodMemberRole = "host" | "member";
export type PodMemberPresenceState = "online" | "offline";

export interface PodMemberPresence {
  userId: string;
  displayName: string;
  role: PodMemberRole;
  presence: PodMemberPresenceState;
  lastSeenAt: number;
  lastAction?: string;
}

export type PodWorkspacePatch =
  | {
      kind: "add_focus_timer";
      panelId: string;
      slot?: "primary" | "secondary" | "dock";
      title?: string;
      durationSeconds?: number;
      label?: string;
      autoStart?: boolean;
      mode?: "countdown" | "countup";
    };

export type PodWorkspaceProposalStatus = "pending" | "applied" | "denied" | "rejected";

export interface PodWorkspaceProposal {
  id: string;
  createdAt: number;
  createdByUserId: string;
  createdByName: string;
  baseRevision: number;
  status: PodWorkspaceProposalStatus;
  patch: PodWorkspacePatch;
  reviewedAt?: number;
  reviewedByUserId?: string;
  reviewedByName?: string;
  rejectionReason?: string;
}

export type PodWorkspaceLastSharedUpdate =
  | {
      kind: "proposal_applied";
      at: number;
      byUserId: string;
      byName: string;
      proposalId: string;
    }
  | {
      kind: "proposal_denied";
      at: number;
      byUserId: string;
      byName: string;
      proposalId: string;
    }
  | {
      kind: "workspace_published";
      at: number;
      byUserId: string;
      byName: string;
    };

export interface PodWorkspaceActorState {
  podId: string;
  hostUserId: string | null;
  revision: number;
  sharedWorkspace: GliaWorkspaceState | null;
  proposals: PodWorkspaceProposal[];
  members: PodMemberPresence[];
  lastSharedUpdate?: PodWorkspaceLastSharedUpdate;
  updatedAt: number;
}
