import { clsx } from 'clsx';
import type { ToolResponse } from '../types';

type View = 'progress-lens' | 'mission-proposals' | 'mission-run' | 'mistake-museum' | 'home';

interface DevToolbarProps {
  currentView: View;
  onNavigate: (view: View, data?: ToolResponse<unknown>) => void;
}

/**
 * Development toolbar for testing different views.
 * Only shown when not running inside ChatGPT iframe.
 */
export function DevToolbar({ currentView, onNavigate }: DevToolbarProps) {
  const views: { id: View; label: string; emoji: string }[] = [
    { id: 'home', label: 'Home', emoji: '🏠' },
    { id: 'progress-lens', label: 'Progress', emoji: '📊' },
    { id: 'mission-proposals', label: 'Missions', emoji: '🎯' },
    { id: 'mission-run', label: 'Run', emoji: '▶️' },
    { id: 'mistake-museum', label: 'Mistakes', emoji: '🏛️' },
  ];

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-black/90 text-white rounded-full px-4 py-2 flex items-center gap-2 shadow-lg z-50">
      <span className="text-xs text-white/60 mr-2">DEV</span>
      {views.map((view) => (
        <button
          key={view.id}
          onClick={() => onNavigate(view.id)}
          className={clsx(
            'px-3 py-1 rounded-full text-sm transition-colors',
            currentView === view.id
              ? 'bg-white text-black'
              : 'hover:bg-white/20'
          )}
          title={view.label}
        >
          {view.emoji}
        </button>
      ))}
    </div>
  );
}
