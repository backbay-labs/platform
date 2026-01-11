import { useState, useEffect, useCallback } from 'react';
import { Play, Pause, Check, Clock, Brain, BookOpen, Lightbulb, X } from 'lucide-react';
import { clsx } from 'clsx';
import type { ToolResponse, CommitMissionOutput, MissionProposal, MissionStep } from '../types';
import { sendFollowUpMessage } from '../lib/openai';

interface MissionRunProps {
  data: ToolResponse<unknown> | null;
  onComplete: () => void;
}

export function MissionRun({ data, onComplete }: MissionRunProps) {
  const content = data?.structuredContent as CommitMissionOutput | undefined;
  const proposal = (data?._meta as { proposal?: MissionProposal })?.proposal;

  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<Set<number>>(new Set());
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isCompleting, setIsCompleting] = useState(false);

  const steps = proposal?.steps ?? [];
  const totalMinutes = proposal?.durationMin ?? 0;
  const totalSeconds = totalMinutes * 60;
  const progress = totalSeconds > 0 ? (elapsedSeconds / totalSeconds) * 100 : 0;

  // Timer
  useEffect(() => {
    if (isPaused || isCompleting) return;

    const interval = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [isPaused, isCompleting]);

  const formatTime = useCallback((seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }, []);

  const handleToggleStep = (index: number) => {
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
        // Auto-advance if completing current step
        if (index === currentStepIndex && index < steps.length - 1) {
          setCurrentStepIndex(index + 1);
        }
      }
      return next;
    });
  };

  const handleComplete = () => {
    setIsCompleting(true);
    setIsPaused(true);

    const completedCount = completedSteps.size;

    // Send follow-up message to chat
    sendFollowUpMessage(
      `✅ Mission "${proposal?.title}" completed!\n` +
        `• Time: ${formatTime(elapsedSeconds)}\n` +
        `• Steps completed: ${completedCount}/${steps.length}\n` +
        `Run ID: ${content?.runId}`
    );

    // Notify parent after a brief delay
    setTimeout(onComplete, 1500);
  };

  const handleAbandon = () => {
    if (confirm('Abandon this mission? Progress will be lost.')) {
      sendFollowUpMessage(`Mission "${proposal?.title}" abandoned after ${formatTime(elapsedSeconds)}.`);
      onComplete();
    }
  };

  if (!content || !proposal) {
    return (
      <div className="fixed inset-0 bg-gpt-bg flex items-center justify-center">
        <p className="text-gpt-text-secondary">Loading mission...</p>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-gpt-bg overflow-auto">
      {/* Header */}
      <div className="sticky top-0 bg-gpt-bg border-b border-gpt-border p-4 z-10">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold">{proposal.title}</h1>
            <p className="text-sm text-gpt-text-secondary">
              Run #{content.runId.slice(-6)}
            </p>
          </div>
          <button
            onClick={handleAbandon}
            className="p-2 text-gpt-text-secondary hover:text-red-500 transition-colors"
            title="Abandon mission"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Timer section */}
      <div className="p-6 max-w-2xl mx-auto">
        <div className="text-center mb-8">
          {/* Big timer */}
          <div className="text-5xl font-mono font-bold mb-4">
            {formatTime(elapsedSeconds)}
          </div>

          {/* Progress bar */}
          <div className="w-full h-2 bg-gpt-surface rounded-full overflow-hidden mb-4">
            <div
              className="h-full bg-gpt-accent transition-all duration-1000"
              style={{ width: `${Math.min(progress, 100)}%` }}
            />
          </div>

          <div className="flex items-center justify-center gap-2 text-sm text-gpt-text-secondary mb-4">
            <Clock className="w-4 h-4" />
            <span>Target: {totalMinutes} minutes</span>
          </div>

          {/* Play/Pause button */}
          <button
            onClick={() => setIsPaused(!isPaused)}
            className={clsx(
              'w-16 h-16 rounded-full flex items-center justify-center transition-colors',
              isPaused
                ? 'bg-gpt-accent text-white'
                : 'bg-gpt-surface text-gpt-text hover:bg-gpt-border'
            )}
          >
            {isPaused ? <Play className="w-6 h-6 ml-1" /> : <Pause className="w-6 h-6" />}
          </button>
        </div>

        {/* Steps checklist */}
        <div className="mb-8">
          <h2 className="text-sm font-medium text-gpt-text-secondary mb-4">
            Steps ({completedSteps.size}/{steps.length})
          </h2>
          <div className="space-y-2">
            {steps.map((step, idx) => (
              <StepCheckItem
                key={idx}
                step={step}
                isCompleted={completedSteps.has(idx)}
                isCurrent={idx === currentStepIndex}
                onToggle={() => handleToggleStep(idx)}
              />
            ))}
          </div>
        </div>

        {/* Complete button */}
        <button
          onClick={handleComplete}
          disabled={isCompleting}
          className={clsx(
            'w-full py-4 rounded-xl font-semibold text-lg transition-colors',
            completedSteps.size === steps.length
              ? 'bg-gpt-accent text-white hover:bg-gpt-accent-hover'
              : 'bg-gpt-surface text-gpt-text-secondary hover:bg-gpt-border'
          )}
        >
          {isCompleting ? (
            <span className="flex items-center justify-center gap-2">
              <Check className="w-5 h-5" />
              Mission Complete!
            </span>
          ) : completedSteps.size === steps.length ? (
            'Complete Mission 🎉'
          ) : (
            `Complete (${completedSteps.size}/${steps.length} steps done)`
          )}
        </button>
      </div>
    </div>
  );
}

function StepCheckItem({
  step,
  isCompleted,
  isCurrent,
  onToggle,
}: {
  step: MissionStep;
  isCompleted: boolean;
  isCurrent: boolean;
  onToggle: () => void;
}) {
  const kindIcon = {
    drill: <Brain className="w-4 h-4 text-purple-500" />,
    review: <BookOpen className="w-4 h-4 text-blue-500" />,
    reflect: <Lightbulb className="w-4 h-4 text-yellow-500" />,
  };

  return (
    <button
      onClick={onToggle}
      className={clsx(
        'w-full flex items-center gap-3 p-3 rounded-lg transition-all text-left',
        isCompleted && 'bg-gpt-accent/10',
        isCurrent && !isCompleted && 'bg-gpt-surface ring-2 ring-gpt-accent',
        !isCurrent && !isCompleted && 'bg-gpt-surface hover:bg-gpt-border'
      )}
    >
      {/* Checkbox */}
      <div
        className={clsx(
          'w-6 h-6 rounded-full border-2 flex items-center justify-center transition-colors',
          isCompleted
            ? 'bg-gpt-accent border-gpt-accent text-white'
            : 'border-gpt-border'
        )}
      >
        {isCompleted && <Check className="w-4 h-4" />}
      </div>

      {/* Icon */}
      {kindIcon[step.kind]}

      {/* Label */}
      <span
        className={clsx(
          'flex-1 font-medium',
          isCompleted && 'line-through text-gpt-text-secondary'
        )}
      >
        {step.label}
      </span>

      {/* Time */}
      <span className="text-sm text-gpt-text-secondary">{step.min}m</span>
    </button>
  );
}
