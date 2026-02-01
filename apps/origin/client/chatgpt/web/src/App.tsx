import { useEffect, useState } from 'react';
import { ProgressLens } from './components/ProgressLens';
import { MissionProposals } from './components/MissionProposals';
import { MissionRun } from './components/MissionRun';
import { MistakeMuseum } from './components/MistakeMuseum';
import { DevToolbar } from './components/DevToolbar';
import { isInChatGPT, getOpenAI, setMockResponse } from './lib/openai';
import type { ToolResponse } from './types';

type View = 'progress-lens' | 'mission-proposals' | 'mission-run' | 'mistake-museum' | 'home';

/**
 * Main app component that routes to different views based on:
 * 1. URL path (for direct navigation during dev)
 * 2. Tool response _ui.template (when rendered by ChatGPT)
 */
export default function App() {
  const [view, setView] = useState<View>('home');
  const [toolData, setToolData] = useState<ToolResponse<unknown> | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Determine view from URL or tool response
  useEffect(() => {
    const path = window.location.pathname;
    
    // Check if we have tool output from ChatGPT
    if (isInChatGPT()) {
      const api = getOpenAI();
      const output = api.toolOutput();
      if (output?._ui?.template) {
        const template = output._ui.template.split('/').pop() || '';
        setToolData(output);
        if (template === 'progress-lens') setView('progress-lens');
        else if (template === 'mission-proposals') setView('mission-proposals');
        else if (template === 'mission-run') setView('mission-run');
        else if (template === 'mistake-museum') setView('mistake-museum');
        return;
      }
    }

    // Fall back to URL path routing (dev mode)
    if (path.includes('progress-lens')) setView('progress-lens');
    else if (path.includes('mission-proposals')) setView('mission-proposals');
    else if (path.includes('mission-run')) setView('mission-run');
    else if (path.includes('mistake-museum')) setView('mistake-museum');
    else setView('home');
  }, []);

  // Handle view changes with data
  const handleViewChange = (newView: View, data?: ToolResponse<unknown>) => {
    setView(newView);
    if (data) {
      setToolData(data);
      // In dev mode, also set this as the mock response
      if (!isInChatGPT()) {
        setMockResponse(data);
      }
    }
  };

  const renderView = () => {
    switch (view) {
      case 'progress-lens':
        return (
          <ProgressLens
            data={toolData}
            onCreateMission={(args) => {
              setIsLoading(true);
              import('./lib/openai').then(({ callTool }) => {
                callTool('glia.create_mission_proposals', args)
                  .then((response) => {
                    handleViewChange('mission-proposals', response);
                  })
                  .finally(() => setIsLoading(false));
              });
            }}
          />
        );

      case 'mission-proposals':
        return (
          <MissionProposals
            data={toolData}
            onSelectProposal={(proposalId) => {
              setIsLoading(true);
              import('./lib/openai').then(({ callTool }) => {
                callTool('glia.commit_mission', { proposalId })
                  .then((response) => {
                    handleViewChange('mission-run', response);
                  })
                  .finally(() => setIsLoading(false));
              });
            }}
            onBack={() => setView('home')}
          />
        );

      case 'mission-run':
        return (
          <MissionRun
            data={toolData}
            onComplete={() => {
              setView('home');
            }}
          />
        );

      case 'mistake-museum':
        return (
          <MistakeMuseum
            data={toolData}
            onDrillCluster={(clusterId) => {
              console.log('Drill cluster:', clusterId);
              // Would call follow-up tool here
            }}
          />
        );

      case 'home':
      default:
        return <HomeView onNavigate={handleViewChange} setIsLoading={setIsLoading} />;
    }
  };

  return (
    <div className="min-h-screen bg-gpt-bg text-gpt-text">
      {/* Loading overlay */}
      {isLoading && (
        <div className="fixed inset-0 bg-black/20 flex items-center justify-center z-50">
          <div className="bg-gpt-surface rounded-lg p-4 shadow-lg">
            <div className="animate-spin w-6 h-6 border-2 border-gpt-accent border-t-transparent rounded-full" />
          </div>
        </div>
      )}

      {/* Main content */}
      {renderView()}

      {/* Dev toolbar (only in dev mode) */}
      {!isInChatGPT() && (
        <DevToolbar
          currentView={view}
          onNavigate={handleViewChange}
        />
      )}
    </div>
  );
}

/**
 * Home view with navigation buttons (dev mode).
 */
function HomeView({
  onNavigate,
  setIsLoading,
}: {
  onNavigate: (view: View, data?: ToolResponse<unknown>) => void;
  setIsLoading: (loading: boolean) => void;
}) {
  const handleLoadProgress = async () => {
    setIsLoading(true);
    const { callTool } = await import('./lib/openai');
    const response = await callTool('glia.get_progress_summary', { timeframe: '7d' });
    onNavigate('progress-lens', response);
    setIsLoading(false);
  };

  const handleLoadMistakes = async () => {
    setIsLoading(true);
    const { callTool } = await import('./lib/openai');
    const response = await callTool('glia.list_mistake_clusters', { timeframe: '7d' });
    onNavigate('mistake-museum', response);
    setIsLoading(false);
  };

  const handleLoadMissions = async () => {
    setIsLoading(true);
    const { callTool } = await import('./lib/openai');
    const response = await callTool('glia.create_mission_proposals', { timeBudgetMin: 30 });
    onNavigate('mission-proposals', response);
    setIsLoading(false);
  };

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <div className="text-center mb-8">
        <h1 className="text-2xl font-semibold mb-2">Glia Coach</h1>
        <p className="text-gpt-text-secondary">
          {isInChatGPT()
            ? 'Ready to assist with your studies.'
            : 'Development mode - Click a view to test.'}
        </p>
      </div>

      <div className="grid gap-4">
        <button
          onClick={handleLoadProgress}
          className="p-4 bg-gpt-surface border border-gpt-border rounded-lg text-left hover:border-gpt-accent transition-colors"
        >
          <h2 className="font-medium mb-1">📊 Progress Lens</h2>
          <p className="text-sm text-gpt-text-secondary">
            View your study stats, weak spots, and recommendations
          </p>
        </button>

        <button
          onClick={handleLoadMissions}
          className="p-4 bg-gpt-surface border border-gpt-border rounded-lg text-left hover:border-gpt-accent transition-colors"
        >
          <h2 className="font-medium mb-1">🎯 Mission Builder</h2>
          <p className="text-sm text-gpt-text-secondary">
            Create a personalized study session
          </p>
        </button>

        <button
          onClick={handleLoadMistakes}
          className="p-4 bg-gpt-surface border border-gpt-border rounded-lg text-left hover:border-gpt-accent transition-colors"
        >
          <h2 className="font-medium mb-1">🏛️ Mistake Museum</h2>
          <p className="text-sm text-gpt-text-secondary">
            Analyze patterns in your mistakes
          </p>
        </button>
      </div>
    </div>
  );
}
