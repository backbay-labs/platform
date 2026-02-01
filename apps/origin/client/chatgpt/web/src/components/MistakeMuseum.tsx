import { useState } from 'react';
import { AlertTriangle, ChevronRight, X, Brain } from 'lucide-react';
import { clsx } from 'clsx';
import type {
  ToolResponse,
  MistakeClustersOutput,
  MistakeClustersMeta,
  MistakeCluster,
  SampleCard,
} from '../types';

interface MistakeMuseumProps {
  data: ToolResponse<unknown> | null;
  onDrillCluster: (clusterId: string) => void;
}

export function MistakeMuseum({ data, onDrillCluster }: MistakeMuseumProps) {
  const [selectedCluster, setSelectedCluster] = useState<string | null>(null);

  const content = data?.structuredContent as MistakeClustersOutput | undefined;
  const meta = data?._meta as MistakeClustersMeta | undefined;
  const clusters = content?.clusters ?? [];

  const selectedClusterData = clusters.find((c) => c.id === selectedCluster);
  const selectedSamples = meta?.sampleCards?.[selectedCluster ?? ''] ?? [];

  return (
    <div className="p-4 max-w-2xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-lg font-medium flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-yellow-500" />
          Mistake Museum
        </h2>
        <p className="text-sm text-gpt-text-secondary mt-1">
          Patterns in your recent mistakes
        </p>
      </div>

      {/* Cluster list */}
      {clusters.length === 0 ? (
        <div className="text-center py-8">
          <p className="text-gpt-text-secondary">
            No mistake patterns found. Great job! 🎉
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {clusters.map((cluster) => (
            <ClusterCard
              key={cluster.id}
              cluster={cluster}
              isSelected={cluster.id === selectedCluster}
              onSelect={() =>
                setSelectedCluster(
                  cluster.id === selectedCluster ? null : cluster.id
                )
              }
              onDrill={() => onDrillCluster(cluster.id)}
            />
          ))}
        </div>
      )}

      {/* Expanded cluster detail */}
      {selectedClusterData && (
        <ClusterDetail
          cluster={selectedClusterData}
          samples={selectedSamples}
          onClose={() => setSelectedCluster(null)}
          onDrill={() => onDrillCluster(selectedClusterData.id)}
        />
      )}
    </div>
  );
}

function ClusterCard({
  cluster,
  isSelected,
  onSelect,
  onDrill,
}: {
  cluster: MistakeCluster;
  isSelected: boolean;
  onSelect: () => void;
  onDrill: () => void;
}) {
  const severityColor =
    cluster.count >= 10
      ? 'border-red-500 bg-red-50 dark:bg-red-900/20'
      : cluster.count >= 5
      ? 'border-yellow-500 bg-yellow-50 dark:bg-yellow-900/20'
      : 'border-gpt-border bg-gpt-surface';

  return (
    <div
      className={clsx(
        'border rounded-lg overflow-hidden transition-all',
        isSelected ? 'ring-2 ring-gpt-accent' : '',
        severityColor
      )}
    >
      <button
        onClick={onSelect}
        className="w-full p-4 text-left flex items-center gap-3"
      >
        {/* Count badge */}
        <div
          className={clsx(
            'w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm',
            cluster.count >= 10
              ? 'bg-red-100 text-red-700 dark:bg-red-800 dark:text-red-200'
              : cluster.count >= 5
              ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-800 dark:text-yellow-200'
              : 'bg-gpt-border text-gpt-text'
          )}
        >
          {cluster.count}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <h3 className="font-medium truncate">{cluster.title}</h3>
          <p className="text-sm text-gpt-text-secondary truncate">
            {cluster.summary}
          </p>
        </div>

        {/* Arrow */}
        <ChevronRight
          className={clsx(
            'w-5 h-5 text-gpt-text-secondary transition-transform',
            isSelected && 'rotate-90'
          )}
        />
      </button>

      {/* Quick action (visible when selected) */}
      {isSelected && (
        <div className="px-4 pb-4 pt-0">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDrill();
            }}
            className="w-full py-2 bg-gpt-accent text-white rounded-lg font-medium hover:bg-gpt-accent-hover transition-colors flex items-center justify-center gap-2"
          >
            <Brain className="w-4 h-4" />
            Drill This Pattern
          </button>
        </div>
      )}
    </div>
  );
}

function ClusterDetail({
  cluster,
  samples,
  onClose,
  onDrill,
}: {
  cluster: MistakeCluster;
  samples: SampleCard[];
  onClose: () => void;
  onDrill: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50">
      <div className="bg-gpt-bg rounded-t-2xl sm:rounded-2xl w-full max-w-lg max-h-[80vh] overflow-auto">
        {/* Header */}
        <div className="sticky top-0 bg-gpt-bg border-b border-gpt-border p-4 flex items-start justify-between">
          <div>
            <h3 className="text-lg font-semibold">{cluster.title}</h3>
            <p className="text-sm text-gpt-text-secondary">{cluster.summary}</p>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-gpt-surface rounded transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stats */}
        <div className="p-4 border-b border-gpt-border">
          <div className="flex items-center gap-4">
            <div className="text-center">
              <p className="text-2xl font-bold">{cluster.count}</p>
              <p className="text-xs text-gpt-text-secondary">Mistakes</p>
            </div>
            <div className="flex-1 h-px bg-gpt-border" />
          </div>
        </div>

        {/* Sample cards */}
        {samples.length > 0 && (
          <div className="p-4">
            <h4 className="text-sm font-medium text-gpt-text-secondary mb-3">
              Sample Questions
            </h4>
            <div className="space-y-3">
              {samples.map((card) => (
                <div
                  key={card.cardId}
                  className="p-3 bg-gpt-surface rounded-lg"
                >
                  <p className="font-medium text-sm mb-2">{card.question}</p>
                  <p className="text-sm text-gpt-text-secondary line-clamp-2">
                    {card.answer}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action */}
        <div className="sticky bottom-0 bg-gpt-bg border-t border-gpt-border p-4">
          <button
            onClick={onDrill}
            className="w-full py-3 bg-gpt-accent text-white rounded-lg font-medium hover:bg-gpt-accent-hover transition-colors flex items-center justify-center gap-2"
          >
            <Brain className="w-4 h-4" />
            Create Drill Mission
          </button>
        </div>
      </div>
    </div>
  );
}
