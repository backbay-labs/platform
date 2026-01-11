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
        <span className="sync-indicator-icon">&#x1F511;</span>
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
        <span className="sync-indicator-icon">&#x2601;</span>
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
        <span className="sync-indicator-icon">&#x26A0;</span>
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
        <span className="sync-indicator-icon">&#x2717;</span>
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
        <span className="sync-indicator-icon sync-indicator-icon--spinning">&#x21BB;</span>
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
        <span className="sync-indicator-icon">&#x2601;</span>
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
      <span className="sync-indicator-icon">&#x2713;</span>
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
