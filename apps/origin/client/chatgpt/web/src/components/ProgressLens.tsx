import { useState } from 'react';
import { TrendingUp, Clock, Flame, AlertTriangle, ChevronRight } from 'lucide-react';
import { clsx } from 'clsx';
import type {
  ToolResponse,
  ProgressSummaryOutput,
  ProgressSummaryMeta,
  CallToAction,
} from '../types';
import { getWidgetState, setWidgetState } from '../lib/openai';

interface ProgressLensProps {
  data: ToolResponse<unknown> | null;
  onCreateMission: (args: Record<string, unknown>) => void;
}

type Timeframe = 'today' | '7d' | '30d';

export function ProgressLens({ data, onCreateMission }: ProgressLensProps) {
  const savedState = getWidgetState();
  const [timeframe, setTimeframe] = useState<Timeframe>(
    savedState.selectedTimeframe ?? '7d'
  );

  // Parse data
  const content = data?.structuredContent as ProgressSummaryOutput | undefined;
  const meta = data?._meta as ProgressSummaryMeta | undefined;

  const handleTimeframeChange = (newTimeframe: Timeframe) => {
    setTimeframe(newTimeframe);
    setWidgetState({ selectedTimeframe: newTimeframe });
    // In a real implementation, this would trigger a tool call to refresh data
  };

  const handleCTA = (cta: CallToAction) => {
    if (cta.action === 'create_mission') {
      onCreateMission(cta.args);
    }
  };

  if (!content) {
    return (
      <div className="p-6">
        <p className="text-gpt-text-secondary">Loading progress data...</p>
      </div>
    );
  }

  return (
    <div className="p-4 max-w-2xl mx-auto">
      {/* Headline */}
      <div className="mb-6">
        <h2 className="text-lg font-medium">{content.headline}</h2>
      </div>

      {/* Timeframe selector */}
      <div className="flex gap-2 mb-6">
        {(['today', '7d', '30d'] as const).map((tf) => (
          <button
            key={tf}
            onClick={() => handleTimeframeChange(tf)}
            className={clsx(
              'px-3 py-1.5 rounded-md text-sm font-medium transition-colors',
              timeframe === tf
                ? 'bg-gpt-accent text-white'
                : 'bg-gpt-surface text-gpt-text-secondary hover:bg-gpt-border'
            )}
          >
            {tf === 'today' ? 'Today' : tf === '7d' ? '7 Days' : '30 Days'}
          </button>
        ))}
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <StatCard
          icon={<TrendingUp className="w-4 h-4" />}
          label="Reviews"
          value={content.stats.reviews.toString()}
        />
        <StatCard
          icon={<Clock className="w-4 h-4" />}
          label="Minutes"
          value={content.stats.minutes.toString()}
        />
        <StatCard
          icon={<Flame className="w-4 h-4" />}
          label="Streak"
          value={`${content.stats.streakDays}d`}
        />
      </div>

      {/* Mini chart (using meta data) */}
      {meta?.chartData && meta.chartData.length > 0 && (
        <div className="mb-6 p-4 bg-gpt-surface rounded-lg">
          <h3 className="text-sm font-medium mb-3 text-gpt-text-secondary">
            Review Activity
          </h3>
          <MiniChart data={meta.chartData} />
        </div>
      )}

      {/* Weakest concepts */}
      {content.weakest.length > 0 && (
        <div className="mb-6">
          <h3 className="text-sm font-medium mb-3 flex items-center gap-2 text-gpt-text-secondary">
            <AlertTriangle className="w-4 h-4" />
            Weak Spots
          </h3>
          <div className="space-y-2">
            {content.weakest.map((concept) => (
              <div
                key={concept.tag}
                className="p-3 bg-gpt-surface rounded-lg flex items-center justify-between"
              >
                <div>
                  <span className="font-medium">{concept.tag}</span>
                  <p className="text-xs text-gpt-text-secondary">{concept.evidence}</p>
                </div>
                <ScoreBadge score={concept.score} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recommended actions */}
      {content.recommendedNext.length > 0 && (
        <div>
          <h3 className="text-sm font-medium mb-3 text-gpt-text-secondary">
            Recommended Next
          </h3>
          <div className="space-y-2">
            {content.recommendedNext.map((cta, idx) => (
              <button
                key={idx}
                onClick={() => handleCTA(cta)}
                className="w-full p-3 bg-gpt-surface border border-gpt-border rounded-lg text-left hover:border-gpt-accent transition-colors flex items-center justify-between group"
              >
                <span className="font-medium">{cta.label}</span>
                <ChevronRight className="w-4 h-4 text-gpt-text-secondary group-hover:text-gpt-accent transition-colors" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="p-3 bg-gpt-surface rounded-lg text-center">
      <div className="flex items-center justify-center gap-1 text-gpt-text-secondary mb-1">
        {icon}
        <span className="text-xs">{label}</span>
      </div>
      <p className="text-xl font-semibold">{value}</p>
    </div>
  );
}

function ScoreBadge({ score }: { score: number }) {
  const percent = Math.round(score * 100);
  const color =
    percent < 50
      ? 'bg-red-100 text-red-700'
      : percent < 70
      ? 'bg-yellow-100 text-yellow-700'
      : 'bg-green-100 text-green-700';

  return (
    <span className={clsx('px-2 py-0.5 rounded text-xs font-medium', color)}>
      {percent}%
    </span>
  );
}

function MiniChart({
  data,
}: {
  data: Array<{ date: string; reviews: number; minutes: number }>;
}) {
  const maxReviews = Math.max(...data.map((d) => d.reviews), 1);

  return (
    <div className="flex items-end gap-1 h-16">
      {data.slice(-7).map((day, idx) => {
        const height = (day.reviews / maxReviews) * 100;
        return (
          <div
            key={idx}
            className="flex-1 bg-gpt-accent/30 rounded-t hover:bg-gpt-accent/50 transition-colors"
            style={{ height: `${Math.max(height, 5)}%` }}
            title={`${day.date}: ${day.reviews} reviews`}
          />
        );
      })}
    </div>
  );
}
