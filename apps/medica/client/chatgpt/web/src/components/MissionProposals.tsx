import { useState } from 'react';
import { Clock, ChevronLeft, ChevronRight, Play, BookOpen, Brain, Lightbulb } from 'lucide-react';
import { clsx } from 'clsx';
import type {
  ToolResponse,
  MissionProposalsOutput,
  MissionProposal,
  MissionStep,
} from '../types';

interface MissionProposalsProps {
  data: ToolResponse<unknown> | null;
  onSelectProposal: (proposalId: string) => void;
  onBack: () => void;
}

export function MissionProposals({ data, onSelectProposal, onBack }: MissionProposalsProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const content = data?.structuredContent as MissionProposalsOutput | undefined;
  const proposals = content?.proposals ?? [];

  const currentProposal = proposals[currentIndex];

  const handlePrev = () => {
    setCurrentIndex((i) => (i > 0 ? i - 1 : proposals.length - 1));
    setConfirmingId(null);
  };

  const handleNext = () => {
    setCurrentIndex((i) => (i < proposals.length - 1 ? i + 1 : 0));
    setConfirmingId(null);
  };

  const handleSelect = (proposal: MissionProposal) => {
    if (confirmingId === proposal.id) {
      // Second click = confirm
      onSelectProposal(proposal.id);
    } else {
      // First click = show confirmation
      setConfirmingId(proposal.id);
    }
  };

  if (!content || proposals.length === 0) {
    return (
      <div className="p-6">
        <p className="text-gpt-text-secondary">No mission proposals available.</p>
      </div>
    );
  }

  return (
    <div className="p-4 max-w-2xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={onBack}
          className="p-1 hover:bg-gpt-surface rounded transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-medium">Choose Your Mission</h2>
      </div>

      {/* Carousel dots */}
      <div className="flex justify-center gap-2 mb-4">
        {proposals.map((_, idx) => (
          <button
            key={idx}
            onClick={() => setCurrentIndex(idx)}
            className={clsx(
              'w-2 h-2 rounded-full transition-colors',
              idx === currentIndex ? 'bg-gpt-accent' : 'bg-gpt-border'
            )}
          />
        ))}
      </div>

      {/* Current proposal card */}
      {currentProposal && (
        <div className="relative">
          {/* Navigation arrows */}
          {proposals.length > 1 && (
            <>
              <button
                onClick={handlePrev}
                className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-4 p-2 bg-gpt-surface rounded-full shadow-lg hover:bg-gpt-border transition-colors z-10"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={handleNext}
                className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-4 p-2 bg-gpt-surface rounded-full shadow-lg hover:bg-gpt-border transition-colors z-10"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}

          {/* Card */}
          <ProposalCard
            proposal={currentProposal}
            isConfirming={confirmingId === currentProposal.id}
            onSelect={() => handleSelect(currentProposal)}
            onCancel={() => setConfirmingId(null)}
          />
        </div>
      )}

      {/* Browse all */}
      <div className="mt-6">
        <h3 className="text-sm font-medium text-gpt-text-secondary mb-3">
          All Options
        </h3>
        <div className="grid gap-2">
          {proposals.map((proposal, idx) => (
            <button
              key={proposal.id}
              onClick={() => setCurrentIndex(idx)}
              className={clsx(
                'p-3 rounded-lg text-left transition-colors',
                idx === currentIndex
                  ? 'bg-gpt-accent/10 border border-gpt-accent'
                  : 'bg-gpt-surface border border-transparent hover:border-gpt-border'
              )}
            >
              <div className="flex items-center justify-between">
                <span className="font-medium">{proposal.title}</span>
                <span className="text-sm text-gpt-text-secondary flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {proposal.durationMin}m
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function ProposalCard({
  proposal,
  isConfirming,
  onSelect,
  onCancel,
}: {
  proposal: MissionProposal;
  isConfirming: boolean;
  onSelect: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="bg-gpt-surface border border-gpt-border rounded-xl p-6">
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="text-xl font-semibold mb-1">{proposal.title}</h3>
          <p className="text-sm text-gpt-text-secondary">{proposal.whyThis}</p>
        </div>
        <div className="flex items-center gap-1 text-gpt-accent font-medium">
          <Clock className="w-4 h-4" />
          {proposal.durationMin}m
        </div>
      </div>

      {/* Steps */}
      <div className="mb-6">
        <h4 className="text-sm font-medium text-gpt-text-secondary mb-3">Steps</h4>
        <div className="space-y-2">
          {proposal.steps.map((step, idx) => (
            <StepRow key={idx} step={step} index={idx + 1} />
          ))}
        </div>
      </div>

      {/* Action button */}
      {isConfirming ? (
        <div className="space-y-2">
          <p className="text-sm text-center text-gpt-text-secondary">
            Start this mission? This will begin tracking your session.
          </p>
          <div className="flex gap-2">
            <button
              onClick={onCancel}
              className="flex-1 py-2 px-4 bg-gpt-border text-gpt-text rounded-lg font-medium hover:bg-gpt-border/80 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={onSelect}
              className="flex-1 py-2 px-4 bg-gpt-accent text-white rounded-lg font-medium hover:bg-gpt-accent-hover transition-colors flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4" />
              Confirm Start
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={onSelect}
          className="w-full py-3 px-4 bg-gpt-accent text-white rounded-lg font-medium hover:bg-gpt-accent-hover transition-colors flex items-center justify-center gap-2"
        >
          <Play className="w-4 h-4" />
          Start Mission
        </button>
      )}
    </div>
  );
}

function StepRow({ step, index }: { step: MissionStep; index: number }) {
  const kindIcon = {
    drill: <Brain className="w-4 h-4 text-purple-500" />,
    review: <BookOpen className="w-4 h-4 text-blue-500" />,
    reflect: <Lightbulb className="w-4 h-4 text-yellow-500" />,
  };

  return (
    <div className="flex items-center gap-3 p-2 bg-gpt-bg rounded-lg">
      <span className="w-6 h-6 rounded-full bg-gpt-border flex items-center justify-center text-xs font-medium">
        {index}
      </span>
      {kindIcon[step.kind]}
      <span className="flex-1">{step.label}</span>
      <span className="text-sm text-gpt-text-secondary">{step.min}m</span>
    </div>
  );
}
