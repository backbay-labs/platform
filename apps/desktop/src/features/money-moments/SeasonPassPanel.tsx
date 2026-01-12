/**
 * SeasonPassPanel - UI component for Season Pass display
 *
 * Shows:
 * - Current level and XP progress
 * - Active challenges (daily/weekly/season)
 * - Reward track with claim buttons
 * - Season timer
 */

import React, { useState, useMemo } from "react";
import {
  useSeasonPass,
  getRarityInfo,
  formatXp,
  type SeasonReward,
  type Challenge,
  type SeasonLevel,
} from "./SeasonPassSystem";

// =============================================================================
// ICONS (minimal line style)
// =============================================================================

function StarIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5">
      <path d="M8 1l2.2 4.4L15 6l-3.5 3.4.8 4.6L8 11.8 3.7 14l.8-4.6L1 6l4.8-.6z" />
    </svg>
  );
}

function TrophyIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M4 2h8v5a4 4 0 1 1-8 0V2z" />
      <path d="M4 4H2a1 1 0 0 0-1 1v1a2 2 0 0 0 2 2h1" />
      <path d="M12 4h2a1 1 0 0 1 1 1v1a2 2 0 0 1-2 2h-1" />
      <path d="M6 14h4M8 11v3" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="8" cy="8" r="6" />
      <path d="M8 4v4l2.5 1.5" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 8l4 4 6-7" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="3" y="7" width="10" height="7" rx="1" />
      <path d="M5 7V5a3 3 0 1 1 6 0v2" />
    </svg>
  );
}

function GiftIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M2 6h12v8H2z" />
      <path d="M8 6v8M2 6h12M4 6V4a2 2 0 0 1 4 0M12 6V4a2 2 0 0 0-4 0" />
    </svg>
  );
}

function FlameIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
      <path d="M8 16c-3.3 0-6-2.7-6-6 0-2 1-3.8 2-5 .3-.4.5-.7.7-1 .5-.7.8-1.5.8-2.5 0-.3.2-.5.5-.5s.5.2.5.5c0 .8.3 1.5.8 2l.2.3c.8 1 2 2.5 2 4.7 0 .3.2.5.5.5s.5-.2.5-.5c0-1-.2-1.8-.5-2.5.8.5 1.5 1.3 2 2.3.8 1.3 1.2 2.5 1.2 3.7 0 3.3-2.7 6-6 6z" />
    </svg>
  );
}

// =============================================================================
// PROGRESS BAR
// =============================================================================

interface XpProgressBarProps {
  currentXp: number;
  nextLevelXp: number;
  level: number;
}

function XpProgressBar({ currentXp, nextLevelXp, level }: XpProgressBarProps) {
  const progress = nextLevelXp > 0 ? Math.min(100, (currentXp / nextLevelXp) * 100) : 100;

  return (
    <div className="season-xp-progress">
      <div className="season-xp-bar">
        <div className="season-xp-fill" style={{ width: `${progress}%` }} />
        <div className="season-xp-glow" style={{ left: `${progress}%` }} />
      </div>
      <div className="season-xp-labels">
        <span className="season-xp-current">{formatXp(currentXp)} XP</span>
        <span className="season-xp-next">{formatXp(nextLevelXp)} XP</span>
      </div>
    </div>
  );
}

// =============================================================================
// CHALLENGE CARD
// =============================================================================

interface ChallengeCardProps {
  challenge: Challenge;
  compact?: boolean;
}

function ChallengeCard({ challenge, compact = false }: ChallengeCardProps) {
  const progress = Math.min(100, (challenge.currentProgress / challenge.targetProgress) * 100);

  return (
    <div className={`season-challenge ${challenge.completed ? "completed" : ""} ${compact ? "compact" : ""}`}>
      <div className="season-challenge-header">
        <span className="season-challenge-title">{challenge.title}</span>
        <span className="season-challenge-xp">+{challenge.xpReward} XP</span>
      </div>
      {!compact && (
        <p className="season-challenge-desc">{challenge.description}</p>
      )}
      <div className="season-challenge-progress">
        <div className="season-challenge-bar">
          <div className="season-challenge-fill" style={{ width: `${progress}%` }} />
        </div>
        <span className="season-challenge-count">
          {challenge.currentProgress}/{challenge.targetProgress}
        </span>
      </div>
      {challenge.completed && (
        <span className="season-challenge-check"><CheckIcon /></span>
      )}
    </div>
  );
}

// =============================================================================
// REWARD ITEM
// =============================================================================

interface RewardItemProps {
  level: number;
  reward: SeasonReward;
  isUnlocked: boolean;
  isClaimed: boolean;
  isClaimable: boolean;
  onClaim: () => void;
}

function RewardItem({ level, reward, isUnlocked, isClaimed, isClaimable, onClaim }: RewardItemProps) {
  const rarityInfo = getRarityInfo(reward.rarity);

  return (
    <div
      className={`season-reward ${isUnlocked ? "unlocked" : "locked"} ${isClaimed ? "claimed" : ""}`}
      style={{ "--rarity-color": rarityInfo.color, "--rarity-glow": rarityInfo.glowColor } as React.CSSProperties}
    >
      <div className="season-reward-level">{level}</div>
      <div className="season-reward-icon">
        {isUnlocked ? <GiftIcon /> : <LockIcon />}
      </div>
      <div className="season-reward-info">
        <span className="season-reward-name">{reward.name}</span>
        <span className="season-reward-rarity" style={{ color: rarityInfo.color }}>
          {rarityInfo.label}
        </span>
      </div>
      {isClaimable && !isClaimed && (
        <button type="button" className="season-reward-claim" onClick={onClaim}>
          Claim
        </button>
      )}
      {isClaimed && (
        <span className="season-reward-claimed"><CheckIcon /></span>
      )}
    </div>
  );
}

// =============================================================================
// REWARD TRACK
// =============================================================================

interface RewardTrackProps {
  levels: SeasonLevel[];
  currentLevel: number;
  claimedLevels: number[];
  onClaimReward: (rewardId: string) => void;
  isPremium: boolean;
}

function RewardTrack({ levels, currentLevel, claimedLevels, onClaimReward, isPremium }: RewardTrackProps) {
  // Show levels around current level (5 before, 5 after)
  const visibleLevels = useMemo(() => {
    const start = Math.max(0, currentLevel - 5);
    const end = Math.min(levels.length, currentLevel + 6);
    return levels.slice(start, end);
  }, [levels, currentLevel]);

  return (
    <div className="season-reward-track">
      <div className="season-reward-track-inner">
        {visibleLevels.map((levelData) => (
          <RewardItem
            key={levelData.level}
            level={levelData.level}
            reward={levelData.reward}
            isUnlocked={currentLevel >= levelData.level}
            isClaimed={claimedLevels.includes(levelData.level)}
            isClaimable={currentLevel >= levelData.level && !claimedLevels.includes(levelData.level)}
            onClaim={() => onClaimReward(levelData.reward.id)}
          />
        ))}
      </div>
    </div>
  );
}

// =============================================================================
// MAIN PANEL
// =============================================================================

type TabId = "challenges" | "rewards";

interface SeasonPassPanelProps {
  /** Compact mode for capsule */
  compact?: boolean;
  /** Premium status */
  isPremium?: boolean;
}

export function SeasonPassPanel({ compact = false, isPremium = false }: SeasonPassPanelProps) {
  const [activeTab, setActiveTab] = useState<TabId>("challenges");

  const {
    currentSeason,
    currentLevel,
    currentXp,
    xpToNextLevel,
    xpMultiplier,
    unclaimedRewards,
    daysRemaining,
    streakDays,
    claimReward,
    getChallenges,
    userProgress,
  } = useSeasonPass({ isPremium });

  const dailyChallenges = getChallenges("daily");
  const weeklyChallenges = getChallenges("weekly");
  const seasonChallenges = getChallenges("season");

  const totalChallenges = dailyChallenges.length + weeklyChallenges.length + seasonChallenges.length;
  const completedChallenges = [...dailyChallenges, ...weeklyChallenges, ...seasonChallenges].filter(c => c.completed).length;

  if (!currentSeason) {
    return (
      <div className="season-pass-panel season-pass-empty">
        <TrophyIcon />
        <span>No active season</span>
      </div>
    );
  }

  const track = isPremium ? currentSeason.premiumTrack : currentSeason.freeTrack;

  return (
    <div className={`season-pass-panel ${compact ? "compact" : ""}`}>
      {/* Header */}
      <div className="season-pass-header">
        <div className="season-pass-title">
          <TrophyIcon />
          <span>{currentSeason.name}</span>
          {isPremium && <span className="season-premium-badge">Premium</span>}
        </div>
        <div className="season-pass-timer">
          <ClockIcon />
          <span>{daysRemaining} days left</span>
        </div>
      </div>

      {/* Level Display */}
      <div className="season-pass-level">
        <div className="season-level-badge">
          <span className="season-level-num">{currentLevel}</span>
          <span className="season-level-label">Level</span>
        </div>
        <div className="season-level-progress">
          <XpProgressBar
            currentXp={currentXp}
            nextLevelXp={currentXp + xpToNextLevel}
            level={currentLevel}
          />
          {xpMultiplier > 1 && (
            <span className="season-xp-boost">
              <FlameIcon /> {xpMultiplier.toFixed(1)}x XP
            </span>
          )}
        </div>
      </div>

      {/* Streak */}
      {streakDays > 0 && (
        <div className="season-streak">
          <FlameIcon />
          <span>{streakDays} day streak</span>
        </div>
      )}

      {/* Unclaimed rewards notification */}
      {unclaimedRewards.length > 0 && (
        <div className="season-unclaimed">
          <GiftIcon />
          <span>{unclaimedRewards.length} reward{unclaimedRewards.length > 1 ? "s" : ""} to claim!</span>
        </div>
      )}

      {/* Tabs */}
      <div className="season-pass-tabs">
        <button
          type="button"
          className={`season-tab ${activeTab === "challenges" ? "active" : ""}`}
          onClick={() => setActiveTab("challenges")}
        >
          Challenges
          <span className="season-tab-badge">{completedChallenges}/{totalChallenges}</span>
        </button>
        <button
          type="button"
          className={`season-tab ${activeTab === "rewards" ? "active" : ""}`}
          onClick={() => setActiveTab("rewards")}
        >
          Rewards
          {unclaimedRewards.length > 0 && (
            <span className="season-tab-badge highlight">{unclaimedRewards.length}</span>
          )}
        </button>
      </div>

      {/* Content */}
      <div className="season-pass-content">
        {activeTab === "challenges" && (
          <div className="season-challenges">
            {/* Daily */}
            <div className="season-challenge-section">
              <h4 className="season-challenge-section-title">Daily</h4>
              {dailyChallenges.map((challenge) => (
                <ChallengeCard key={challenge.id} challenge={challenge} compact={compact} />
              ))}
            </div>

            {/* Weekly */}
            <div className="season-challenge-section">
              <h4 className="season-challenge-section-title">Weekly</h4>
              {weeklyChallenges.map((challenge) => (
                <ChallengeCard key={challenge.id} challenge={challenge} compact={compact} />
              ))}
            </div>

            {/* Season */}
            {!compact && (
              <div className="season-challenge-section">
                <h4 className="season-challenge-section-title">Season Goals</h4>
                {seasonChallenges.map((challenge) => (
                  <ChallengeCard key={challenge.id} challenge={challenge} />
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "rewards" && (
          <RewardTrack
            levels={track.levels}
            currentLevel={currentLevel}
            claimedLevels={userProgress.claimedLevels}
            onClaimReward={claimReward}
            isPremium={isPremium}
          />
        )}
      </div>
    </div>
  );
}

// =============================================================================
// COMPACT INDICATOR (for shell bar)
// =============================================================================

interface SeasonPassIndicatorProps {
  onClick?: () => void;
}

export function SeasonPassIndicator({ onClick }: SeasonPassIndicatorProps) {
  const { currentLevel, xpToNextLevel, currentXp, unclaimedRewards, streakDays } = useSeasonPass();

  const progress = xpToNextLevel > 0 ? Math.min(100, (currentXp / (currentXp + xpToNextLevel)) * 100) : 100;

  return (
    <button type="button" className="season-indicator" onClick={onClick} title="Season Pass">
      <div className="season-indicator-level">
        <TrophyIcon />
        <span>{currentLevel}</span>
      </div>
      <div className="season-indicator-bar">
        <div className="season-indicator-fill" style={{ width: `${progress}%` }} />
      </div>
      {streakDays > 0 && (
        <div className="season-indicator-streak">
          <FlameIcon />
          <span>{streakDays}</span>
        </div>
      )}
      {unclaimedRewards.length > 0 && (
        <span className="season-indicator-badge">{unclaimedRewards.length}</span>
      )}
    </button>
  );
}

export default SeasonPassPanel;
