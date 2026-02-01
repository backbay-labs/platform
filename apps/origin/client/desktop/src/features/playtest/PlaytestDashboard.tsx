/**
 * PlaytestDashboard - Real-time monitoring of autonomous playtest loop
 *
 * Displays:
 * - Loop state and controls (pause/resume/stop)
 * - Episode collection metrics
 * - Training progress (loss curves)
 * - Exploration coverage
 * - Recent episodes list
 */

import { useEffect, useState } from 'react';
import {
  usePlaytestMetrics,
  type LoopState,
  type EpisodeInfo,
} from '../../hooks/usePlaytestMetrics';

// State badge colors (using OKLCH tokens from tokens.css)
const STATE_COLORS: Record<LoopState, string> = {
  idle: 'var(--slate)',
  collecting: 'var(--signal-active)',
  packaging: 'var(--signal-warning)',
  training: 'var(--signal-info)',
  evaluating: 'var(--signal-info)',
  deploying: 'var(--signal-success)',
  paused: 'var(--signal-warning)',
  stopped: 'var(--signal-error)',
  disconnected: 'var(--slate)',
};

interface MetricCardProps {
  label: string;
  value: string | number;
  subValue?: string;
  trend?: 'up' | 'down' | 'neutral';
}

function MetricCard({ label, value, subValue, trend }: MetricCardProps) {
  const trendIcon = trend === 'up' ? '↑' : trend === 'down' ? '↓' : '';
  const trendColor =
    trend === 'up'
      ? 'var(--color-success)'
      : trend === 'down'
        ? 'var(--color-error)'
        : 'inherit';

  return (
    <div className="playtest-metric-card">
      <div className="metric-label">{label}</div>
      <div className="metric-value">
        {typeof value === 'number' ? value.toLocaleString() : value}
        {trendIcon && (
          <span className="metric-trend" style={{ color: trendColor }}>
            {trendIcon}
          </span>
        )}
      </div>
      {subValue && <div className="metric-subvalue">{subValue}</div>}
    </div>
  );
}

interface StateBadgeProps {
  state: LoopState;
}

function StateBadge({ state }: StateBadgeProps) {
  return (
    <div
      className="playtest-state-badge"
      style={{ backgroundColor: STATE_COLORS[state] }}
    >
      <span className="state-indicator" />
      <span className="state-label">{state.toUpperCase()}</span>
    </div>
  );
}

interface ControlsProps {
  state: LoopState;
  connected: boolean;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onReconnect: () => void;
}

function Controls({
  state,
  connected,
  onPause,
  onResume,
  onStop,
  onReconnect,
}: ControlsProps) {
  if (!connected) {
    return (
      <div className="playtest-controls">
        <button className="control-btn reconnect" onClick={onReconnect}>
          Reconnect
        </button>
      </div>
    );
  }

  const isPaused = state === 'paused';
  const isRunning = ['collecting', 'packaging', 'training', 'evaluating', 'deploying'].includes(
    state
  );
  const isStopped = state === 'stopped' || state === 'idle';

  return (
    <div className="playtest-controls">
      {isRunning && (
        <button className="control-btn pause" onClick={onPause}>
          ⏸ Pause
        </button>
      )}
      {isPaused && (
        <button className="control-btn resume" onClick={onResume}>
          ▶ Resume
        </button>
      )}
      {(isRunning || isPaused) && (
        <button className="control-btn stop" onClick={onStop}>
          ⏹ Stop
        </button>
      )}
      {isStopped && (
        <span className="control-hint">Start loop from terminal to begin</span>
      )}
    </div>
  );
}

interface LossCurveProps {
  currentLoss: number;
  bestLoss: number;
  trainingSteps: number;
}

function LossCurve({ currentLoss, bestLoss, trainingSteps }: LossCurveProps) {
  // Simple visualization - in production would use a proper charting library
  const improvement = bestLoss < Infinity ? ((currentLoss - bestLoss) / bestLoss) * 100 : 0;

  return (
    <div className="playtest-loss-curve">
      <h4>Training Progress</h4>
      <div className="loss-stats">
        <div className="loss-stat">
          <span className="loss-label">Current Loss</span>
          <span className="loss-value">
            {currentLoss === Infinity ? '—' : currentLoss.toFixed(4)}
          </span>
        </div>
        <div className="loss-stat">
          <span className="loss-label">Best Loss</span>
          <span className="loss-value best">
            {bestLoss === Infinity ? '—' : bestLoss.toFixed(4)}
          </span>
        </div>
        <div className="loss-stat">
          <span className="loss-label">Steps</span>
          <span className="loss-value">{trainingSteps.toLocaleString()}</span>
        </div>
      </div>
      {improvement > 0 && (
        <div className="loss-improvement">
          {improvement.toFixed(1)}% above best
        </div>
      )}
    </div>
  );
}

interface CoverageDisplayProps {
  coverageRatio: number;
  explorationDiversity: number;
}

function CoverageDisplay({ coverageRatio, explorationDiversity }: CoverageDisplayProps) {
  const coveragePercent = Math.round(coverageRatio * 100);
  const diversityPercent = Math.round(explorationDiversity * 100);

  return (
    <div className="playtest-coverage">
      <h4>Exploration</h4>
      <div className="coverage-bars">
        <div className="coverage-bar-container">
          <span className="coverage-label">Coverage</span>
          <div className="coverage-bar">
            <div
              className="coverage-fill"
              style={{ width: `${coveragePercent}%` }}
            />
          </div>
          <span className="coverage-percent">{coveragePercent}%</span>
        </div>
        <div className="coverage-bar-container">
          <span className="coverage-label">Diversity</span>
          <div className="coverage-bar diversity">
            <div
              className="coverage-fill"
              style={{ width: `${diversityPercent}%` }}
            />
          </div>
          <span className="coverage-percent">{diversityPercent}%</span>
        </div>
      </div>
    </div>
  );
}

interface EpisodeListProps {
  episodes: EpisodeInfo[];
  loading: boolean;
}

function EpisodeList({ episodes, loading }: EpisodeListProps) {
  if (loading) {
    return (
      <div className="playtest-episodes">
        <h4>Recent Episodes</h4>
        <div className="episodes-loading">Loading...</div>
      </div>
    );
  }

  return (
    <div className="playtest-episodes">
      <h4>Recent Episodes</h4>
      {episodes.length === 0 ? (
        <div className="episodes-empty">No episodes collected yet</div>
      ) : (
        <div className="episodes-list">
          {episodes.slice(0, 10).map((ep) => (
            <div key={ep.id} className="episode-item">
              <span className="episode-id">{ep.id}</span>
              {ep.frame_count && (
                <span className="episode-frames">{ep.frame_count} frames</span>
              )}
              {ep.duration_s && (
                <span className="episode-duration">{ep.duration_s.toFixed(1)}s</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function PlaytestDashboard() {
  const {
    metrics,
    state,
    connected,
    error,
    pause,
    resume,
    stop,
    queryEpisodes,
    reconnect,
  } = usePlaytestMetrics();

  const [episodes, setEpisodes] = useState<EpisodeInfo[]>([]);
  const [episodesLoading, setEpisodesLoading] = useState(false);

  // Load episodes periodically
  useEffect(() => {
    if (!connected) return;

    const loadEpisodes = async () => {
      setEpisodesLoading(true);
      const eps = await queryEpisodes();
      setEpisodes(eps);
      setEpisodesLoading(false);
    };

    loadEpisodes();
    const interval = setInterval(loadEpisodes, 10000);

    return () => clearInterval(interval);
  }, [connected, queryEpisodes]);

  const formatUptime = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    if (minutes > 0) {
      return `${minutes}m ${secs}s`;
    }
    return `${secs}s`;
  };

  return (
    <div className="playtest-dashboard">
      <header className="playtest-header">
        <h2>Autonomous Playtest Loop</h2>
        <div className="header-right">
          <StateBadge state={state} />
          {!connected && <span className="connection-error">Disconnected</span>}
        </div>
      </header>

      {error && <div className="playtest-error">{error}</div>}

      <Controls
        state={state}
        connected={connected}
        onPause={pause}
        onResume={resume}
        onStop={stop}
        onReconnect={reconnect}
      />

      <div className="playtest-metrics-grid">
        <MetricCard
          label="Episodes"
          value={metrics?.total_episodes ?? 0}
          subValue={`${metrics?.successful_episodes ?? 0} successful`}
        />
        <MetricCard
          label="Total Frames"
          value={metrics?.total_frames ?? 0}
          subValue={`${Math.round(metrics?.frames_per_hour ?? 0)}/hr`}
        />
        <MetricCard
          label="Transitions"
          value={metrics?.total_transitions ?? 0}
        />
        <MetricCard
          label="Uptime"
          value={formatUptime(metrics?.uptime_seconds ?? 0)}
        />
        <MetricCard
          label="Plateaus"
          value={metrics?.plateau_count ?? 0}
          subValue={`${metrics?.policy_updates ?? 0} updates`}
        />
        <MetricCard
          label="Success Rate"
          value={`${Math.round((metrics?.success_rate ?? 0) * 100)}%`}
        />
      </div>

      <div className="playtest-panels">
        <LossCurve
          currentLoss={metrics?.current_loss ?? Infinity}
          bestLoss={metrics?.best_loss ?? Infinity}
          trainingSteps={metrics?.training_steps ?? 0}
        />

        <CoverageDisplay
          coverageRatio={metrics?.coverage_ratio ?? 0}
          explorationDiversity={metrics?.exploration_diversity ?? 0}
        />

        <EpisodeList episodes={episodes} loading={episodesLoading} />
      </div>
    </div>
  );
}

export default PlaytestDashboard;
