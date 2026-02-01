/**
 * SyncStatusIndicator - Cloud sync status indicator for the command bar
 *
 * Shows combined wallet + sync status:
 * - Wallet disconnected: Shows connect button
 * - Wallet connected but no project linked: Shows link project
 * - Linked and synced: Shows sync status
 */
import React, { useState } from "react";
import { useSyncStore, selectHasPendingChanges, selectIsSyncing } from "@/state/syncStore";
import { useWalletAuthOptional } from "@/context/WalletAuthContext";

// =============================================================================
// Icons
// =============================================================================

function KeyIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="12" height="12">
      <path d="M0 8a4 4 0 0 1 7.465-2H14a.5.5 0 0 1 .354.146l1.5 1.5a.5.5 0 0 1 0 .708l-1.5 1.5a.5.5 0 0 1-.708 0L13 9.207l-.646.647a.5.5 0 0 1-.708 0L11 9.207l-.646.647a.5.5 0 0 1-.708 0L9 9.207l-.646.647A.5.5 0 0 1 8 10h-.535A4 4 0 0 1 0 8zm4-3a3 3 0 1 0 2.712 4.285A.5.5 0 0 1 7.163 9h.63l.853-.854a.5.5 0 0 1 .708 0l.646.647.646-.647a.5.5 0 0 1 .708 0l.646.647.646-.647a.5.5 0 0 1 .708 0l.646.647.793-.793-1-1H7.163a.5.5 0 0 1-.45-.285A3 3 0 0 0 4 5zm1 3a1 1 0 1 1-2 0 1 1 0 0 1 2 0z" />
    </svg>
  );
}

function CloudIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="12" height="12">
      <path d="M4.406 3.342A5.53 5.53 0 0 1 8 2c2.69 0 4.923 2 5.166 4.579C14.758 6.804 16 8.137 16 9.773 16 11.569 14.502 13 12.687 13H3.781C1.708 13 0 11.366 0 9.318c0-1.763 1.266-3.223 2.942-3.593.143-.863.698-1.723 1.464-2.383zm.653.757c-.757.653-1.153 1.44-1.153 2.056v.448l-.445.049C2.064 6.805 1 7.952 1 9.318 1 10.785 2.23 12 3.781 12h8.906C13.98 12 15 10.988 15 9.773c0-1.216-1.02-2.228-2.313-2.228h-.5v-.5C12.188 4.825 10.328 3 8 3a4.53 4.53 0 0 0-2.941 1.1z" />
    </svg>
  );
}

function WarningIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="12" height="12">
      <path d="M8.982 1.566a1.13 1.13 0 0 0-1.96 0L.165 13.233c-.457.778.091 1.767.98 1.767h13.713c.889 0 1.438-.99.98-1.767L8.982 1.566zM8 5c.535 0 .954.462.9.995l-.35 3.507a.552.552 0 0 1-1.1 0L7.1 5.995A.905.905 0 0 1 8 5zm.002 6a1 1 0 1 1 0 2 1 1 0 0 1 0-2z" />
    </svg>
  );
}

function ErrorIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="12" height="12">
      <path d="M4.646 4.646a.5.5 0 0 1 .708 0L8 7.293l2.646-2.647a.5.5 0 0 1 .708.708L8.707 8l2.647 2.646a.5.5 0 0 1-.708.708L8 8.707l-2.646 2.647a.5.5 0 0 1-.708-.708L7.293 8 4.646 5.354a.5.5 0 0 1 0-.708z" />
    </svg>
  );
}

function SyncIcon({ spinning = false }: { spinning?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="currentColor"
      width="12"
      height="12"
      className={spinning ? "sync-indicator-icon--spinning" : ""}
    >
      <path d="M11.534 7h3.932a.25.25 0 0 1 .192.41l-1.966 2.36a.25.25 0 0 1-.384 0l-1.966-2.36a.25.25 0 0 1 .192-.41zm-11 2h3.932a.25.25 0 0 0 .192-.41L2.692 6.23a.25.25 0 0 0-.384 0L.342 8.59A.25.25 0 0 0 .534 9z" />
      <path fillRule="evenodd" d="M8 3c-1.552 0-2.94.707-3.857 1.818a.5.5 0 1 1-.771-.636A6.002 6.002 0 0 1 13.917 7H12.9A5.002 5.002 0 0 0 8 3zM3.1 9a5.002 5.002 0 0 0 8.757 2.182.5.5 0 1 1 .771.636A6.002 6.002 0 0 1 2.083 9H3.1z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="12" height="12">
      <path d="M13.854 3.646a.5.5 0 0 1 0 .708l-7 7a.5.5 0 0 1-.708 0l-3.5-3.5a.5.5 0 1 1 .708-.708L6.5 10.293l6.646-6.647a.5.5 0 0 1 .708 0z" />
    </svg>
  );
}

interface SyncStatusIndicatorProps {
  /** Click handler for manual sync trigger */
  onSyncClick?: () => void;
  /** Click handler for opening sync settings */
  onSettingsClick?: () => void;
  /** Click handler for wallet connection */
  onWalletClick?: () => void;
}

export function SyncStatusIndicator({ onSyncClick, onSettingsClick, onWalletClick }: SyncStatusIndicatorProps) {
  const [isHovered, setIsHovered] = useState(false);

  // Wallet auth state
  const walletAuth = useWalletAuthOptional();
  const isWalletConnected = walletAuth?.isConnected ?? false;
  const walletAddress = walletAuth?.address;

  // Sync store state
  const cloudProject = useSyncStore((s) => s.cloudProject);
  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const error = useSyncStore((s) => s.error);
  const conflicts = useSyncStore((s) => s.conflicts);
  const pendingCount = useSyncStore((s) =>
    s.pendingChanges.issues.length +
    s.pendingChanges.worlds.length +
    s.pendingChanges.runs.length
  );
  const hasPendingChanges = useSyncStore(selectHasPendingChanges);
  const isSyncing = useSyncStore(selectIsSyncing);

  // Format wallet address for display
  const formatAddress = (addr: string) => {
    if (addr.length <= 10) return addr;
    return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
  };

  // Wallet not connected - show connect wallet button
  if (!isWalletConnected) {
    return (
      <button
        className="sync-indicator sync-indicator--wallet-disconnected"
        onClick={onWalletClick ?? onSettingsClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        title="Connect wallet to enable sync"
        type="button"
      >
        <span className="sync-indicator-icon"><KeyIcon /></span>
        {isHovered && <span className="sync-indicator-label">Connect Wallet</span>}
      </button>
    );
  }

  // Wallet connected but no project linked - show link project
  if (!cloudProject) {
    return (
      <button
        className="sync-indicator sync-indicator--disconnected"
        onClick={onSettingsClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        title={`Wallet: ${formatAddress(walletAddress ?? "")} | Link a project`}
        type="button"
      >
        <span className="sync-indicator-icon"><CloudIcon /></span>
        {isHovered && <span className="sync-indicator-label">Link Project</span>}
      </button>
    );
  }

  // Has conflicts - show warning state
  if (conflicts.length > 0) {
    return (
      <button
        className="sync-indicator sync-indicator--conflict"
        onClick={onSyncClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        title={`${conflicts.length} sync conflict${conflicts.length > 1 ? 's' : ''}`}
        type="button"
      >
        <span className="sync-indicator-icon"><WarningIcon /></span>
        <span className="sync-indicator-badge">{conflicts.length}</span>
        {isHovered && <span className="sync-indicator-label">Conflicts</span>}
      </button>
    );
  }

  // Has error - show error state
  if (error) {
    return (
      <button
        className="sync-indicator sync-indicator--error"
        onClick={onSyncClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        title={`Sync error: ${error}`}
        type="button"
      >
        <span className="sync-indicator-icon"><ErrorIcon /></span>
        {isHovered && <span className="sync-indicator-label">Error</span>}
      </button>
    );
  }

  // Currently syncing
  if (isSyncing) {
    return (
      <div
        className="sync-indicator sync-indicator--syncing"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        title="Syncing..."
      >
        <span className="sync-indicator-icon"><SyncIcon spinning /></span>
        {isHovered && <span className="sync-indicator-label">Syncing</span>}
      </div>
    );
  }

  // Has pending changes
  if (hasPendingChanges) {
    return (
      <button
        className="sync-indicator sync-indicator--pending"
        onClick={onSyncClick}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        title={`${pendingCount} pending change${pendingCount > 1 ? 's' : ''}`}
        type="button"
      >
        <span className="sync-indicator-icon"><CloudIcon /></span>
        <span className="sync-indicator-badge">{pendingCount}</span>
        {isHovered && <span className="sync-indicator-label">Push</span>}
      </button>
    );
  }

  // All synced - show success state
  const timeAgo = lastSyncedAt ? formatTimeAgo(lastSyncedAt) : null;

  return (
    <button
      className="sync-indicator sync-indicator--synced"
      onClick={onSyncClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      title={timeAgo ? `Last synced: ${timeAgo}` : 'Synced'}
      type="button"
    >
      <span className="sync-indicator-icon"><CheckIcon /></span>
      {isHovered && <span className="sync-indicator-label">{timeAgo ?? 'Synced'}</span>}
    </button>
  );
}

/**
 * Format a timestamp as a relative time string
 */
function formatTimeAgo(isoString: string): string {
  const date = new Date(isoString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffSec < 60) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHour < 24) return `${diffHour}h ago`;
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString();
}

export default SyncStatusIndicator;
