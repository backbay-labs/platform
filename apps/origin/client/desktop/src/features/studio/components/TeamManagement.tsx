/**
 * TeamManagement - Manage team members and invitations
 */

import { useState } from "react";
import { useStudio } from "../StudioContext";
import type { MemberRole, TeamMember, TeamInvite } from "../types";

const ROLE_LABELS: Record<MemberRole, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
  viewer: "Viewer",
};

const ROLE_DESCRIPTIONS: Record<MemberRole, string> = {
  owner: "Full access, billing, and ownership transfer",
  admin: "Manage team, settings, and all resources",
  member: "Create and edit resources",
  viewer: "View-only access to resources",
};

export function TeamManagement() {
  const {
    state,
    openInviteModal,
    updateMemberRole,
    removeMember,
    revokeInvite,
    isFeatureAvailable,
  } = useStudio();

  const { organization, loading } = state;
  const [selectedMember, setSelectedMember] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  if (!organization) return null;

  const members = organization.members;
  const pendingInvites = organization.pendingInvites.filter((i) => i.status === "pending");
  const currentUserId = organization.ownerId;

  const handleRoleChange = async (memberId: string, newRole: MemberRole) => {
    try {
      await updateMemberRole(memberId, newRole);
      setSelectedMember(null);
    } catch {
      // Error handled in context
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    try {
      await removeMember(memberId);
      setConfirmRemove(null);
    } catch {
      // Error handled in context
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    try {
      await revokeInvite(inviteId);
    } catch {
      // Error handled in context
    }
  };

  const formatDate = (iso: string) => {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatRelative = (iso: string) => {
    const date = new Date(iso);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
    return formatDate(iso);
  };

  return (
    <div className="team-management">
      {/* Header */}
      <div className="team-header">
        <div className="team-title">
          <h2>Team Members</h2>
          <span className="member-count">
            {members.length} member{members.length !== 1 ? "s" : ""}
            {pendingInvites.length > 0 && ` · ${pendingInvites.length} pending`}
          </span>
        </div>
        <button className="btn-invite" onClick={openInviteModal}>
          + Invite Member
        </button>
      </div>

      {/* Members List */}
      <div className="members-list">
        {members.map((member) => (
          <div key={member.id} className="member-card">
            <div className="member-avatar">
              {member.avatarUrl ? (
                <img src={member.avatarUrl} alt="" />
              ) : (
                <span className="avatar-placeholder">
                  {member.displayName.charAt(0).toUpperCase()}
                </span>
              )}
            </div>

            <div className="member-info">
              <div className="member-name">
                {member.displayName}
                {member.userId === currentUserId && (
                  <span className="you-badge">You</span>
                )}
              </div>
              <div className="member-email">{member.email}</div>
              <div className="member-meta">
                <span>Joined {formatRelative(member.joinedAt)}</span>
                {member.lastActiveAt && (
                  <span>Active {formatRelative(member.lastActiveAt)}</span>
                )}
              </div>
            </div>

            <div className="member-role">
              {member.role === "owner" ? (
                <span className="role-badge owner">{ROLE_LABELS[member.role]}</span>
              ) : selectedMember === member.id ? (
                <div className="role-selector">
                  {(["admin", "member", "viewer"] as MemberRole[]).map((role) => (
                    <button
                      key={role}
                      className={`role-option ${member.role === role ? "selected" : ""}`}
                      onClick={() => handleRoleChange(member.id, role)}
                    >
                      <span className="role-name">{ROLE_LABELS[role]}</span>
                      <span className="role-desc">{ROLE_DESCRIPTIONS[role]}</span>
                    </button>
                  ))}
                  <button
                    className="role-cancel"
                    onClick={() => setSelectedMember(null)}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  className="role-badge editable"
                  onClick={() => setSelectedMember(member.id)}
                >
                  {ROLE_LABELS[member.role]}
                  <span className="edit-icon">^</span>
                </button>
              )}
            </div>

            <div className="member-actions">
              {member.role !== "owner" && member.userId !== currentUserId && (
                <>
                  {confirmRemove === member.id ? (
                    <div className="confirm-remove">
                      <span>Remove?</span>
                      <button
                        className="btn-confirm"
                        onClick={() => handleRemoveMember(member.id)}
                      >
                        Yes
                      </button>
                      <button
                        className="btn-cancel"
                        onClick={() => setConfirmRemove(null)}
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      className="btn-remove"
                      onClick={() => setConfirmRemove(member.id)}
                    >
                      Remove
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Pending Invites */}
      {pendingInvites.length > 0 && (
        <div className="pending-invites">
          <h3>Pending Invitations</h3>
          <div className="invites-list">
            {pendingInvites.map((invite) => (
              <div key={invite.id} className="invite-card">
                <div className="invite-info">
                  <div className="invite-email">{invite.email}</div>
                  <div className="invite-meta">
                    <span className="role-badge">{ROLE_LABELS[invite.role]}</span>
                    <span className="invite-date">
                      Sent {formatRelative(invite.invitedAt)}
                    </span>
                    <span className="invite-expires">
                      Expires {formatDate(invite.expiresAt)}
                    </span>
                  </div>
                </div>
                <div className="invite-actions">
                  <button className="btn-resend">Resend</button>
                  <button
                    className="btn-revoke"
                    onClick={() => handleRevokeInvite(invite.id)}
                  >
                    Revoke
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Team Features */}
      <div className="team-features">
        <h3>Team Features</h3>
        <div className="features-grid">
          <div className={`feature-item ${isFeatureAvailable("ssoEnabled") ? "available" : "locked"}`}>
            <span className="feature-icon">{isFeatureAvailable("ssoEnabled") ? "*" : "-"}</span>
            <span className="feature-name">SSO / SAML</span>
            {!isFeatureAvailable("ssoEnabled") && (
              <span className="upgrade-hint">Studio+</span>
            )}
          </div>
          <div className={`feature-item ${isFeatureAvailable("auditLogs") ? "available" : "locked"}`}>
            <span className="feature-icon">{isFeatureAvailable("auditLogs") ? "*" : "-"}</span>
            <span className="feature-name">Audit Logs</span>
            {!isFeatureAvailable("auditLogs") && (
              <span className="upgrade-hint">Studio+</span>
            )}
          </div>
          <div className={`feature-item ${isFeatureAvailable("advancedAnalytics") ? "available" : "locked"}`}>
            <span className="feature-icon">{isFeatureAvailable("advancedAnalytics") ? "*" : "-"}</span>
            <span className="feature-name">Analytics</span>
            {!isFeatureAvailable("advancedAnalytics") && (
              <span className="upgrade-hint">Studio+</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Invite Modal Component
// ---------------------------------------------------------------------------

export function InviteMemberModal() {
  const { state, inviteMember, closeInviteModal } = useStudio();
  const { ui, loading } = state;

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("member");
  const [error, setError] = useState<string | null>(null);

  if (!ui.showInviteModal) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError("Email is required");
      return;
    }

    if (!email.includes("@")) {
      setError("Invalid email address");
      return;
    }

    try {
      await inviteMember({ email, role });
      setEmail("");
      setRole("member");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send invite");
    }
  };

  return (
    <div className="modal-overlay" onClick={closeInviteModal}>
      <div className="modal-content invite-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Invite Team Member</h2>
          <button className="modal-close" onClick={closeInviteModal}>
            &times;
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {error && <div className="modal-error">{error}</div>}

          <div className="form-field">
            <label>Email Address</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="colleague@company.com"
              autoFocus
            />
          </div>

          <div className="form-field">
            <label>Role</label>
            <div className="role-options">
              {(["admin", "member", "viewer"] as MemberRole[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`role-option ${role === r ? "selected" : ""}`}
                  onClick={() => setRole(r)}
                >
                  <span className="role-name">{ROLE_LABELS[r]}</span>
                  <span className="role-desc">{ROLE_DESCRIPTIONS[r]}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn-secondary"
              onClick={closeInviteModal}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={loading.invite}
            >
              {loading.invite ? "Sending..." : "Send Invitation"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
