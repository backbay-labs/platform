'use client';

import styled, { keyframes } from 'styled-components';
import type { IntentionSuggestion } from '@/lib/sigil/drawing/types';

interface IntentionSuggestionsProps {
  suggestions: IntentionSuggestion[];
  isAnalyzing: boolean;
  onSelect: (theme: string) => void;
  selectedIntention: string;
}

const shimmer = keyframes`
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
`;

const fadeIn = keyframes`
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

const Container = styled.div`
  padding: 12px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgBase};
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
`;

const Title = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
`;

const AnalyzingText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.gold};
  background: linear-gradient(
    90deg,
    ${({ theme }) => theme.colors.gold}66,
    ${({ theme }) => theme.colors.gold},
    ${({ theme }) => theme.colors.gold}66
  );
  background-size: 200% 100%;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  animation: ${shimmer} 1.5s linear infinite;
`;

const ChipContainer = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

const SuggestionChip = styled.button<{
  $confidence: number;
  $selected: boolean;
  $delay: number;
}>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme, $selected }) =>
    $selected ? theme.colors.gold : theme.colors.textBase};
  background: ${({ theme, $selected, $confidence }) =>
    $selected
      ? theme.colors.gold + '22'
      : `rgba(255, 255, 255, ${0.02 + $confidence * 0.06})`};
  border: 1px solid ${({ theme, $selected, $confidence }) =>
    $selected
      ? theme.colors.gold
      : `rgba(255, 255, 255, ${0.08 + $confidence * 0.12})`};
  border-radius: 16px;
  cursor: pointer;
  transition: all 0.2s ease;
  animation: ${fadeIn} 0.3s ease-out forwards;
  animation-delay: ${({ $delay }) => $delay}ms;
  opacity: 0;

  &:hover {
    background: ${({ theme }) => theme.colors.gold}15;
    border-color: ${({ theme }) => theme.colors.gold}88;
    transform: translateY(-1px);
  }

  &:active {
    transform: translateY(0);
  }
`;

const ConfidenceDot = styled.span<{ $confidence: number }>`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ theme, $confidence }) =>
    $confidence > 0.7
      ? theme.colors.gold
      : $confidence > 0.4
      ? theme.colors.textBase
      : theme.colors.textMuted};
  opacity: ${({ $confidence }) => 0.4 + $confidence * 0.6};
`;

const EmptyState = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textMuted};
  font-style: italic;
  padding: 8px 0;
`;

const SelectedDisplay = styled.div`
  margin-top: 8px;
  padding: 8px 12px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  background: ${({ theme }) => theme.colors.gold}11;
  border: 1px solid ${({ theme }) => theme.colors.gold}44;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};

  span {
    color: ${({ theme }) => theme.colors.gold};
    font-weight: ${({ theme }) => theme.fontWeights.medium};
  }
`;

export function IntentionSuggestions({
  suggestions,
  isAnalyzing,
  onSelect,
  selectedIntention,
}: IntentionSuggestionsProps) {
  if (suggestions.length === 0 && !isAnalyzing && !selectedIntention) {
    return (
      <Container>
        <Header>
          <Title>Suggested Intentions</Title>
        </Header>
        <EmptyState>Draw something to receive intention suggestions...</EmptyState>
      </Container>
    );
  }

  return (
    <Container>
      <Header>
        <Title>Suggested Intentions</Title>
        {isAnalyzing && <AnalyzingText>Analyzing...</AnalyzingText>}
      </Header>

      <ChipContainer>
        {suggestions.map((suggestion, index) => (
          <SuggestionChip
            key={`${suggestion.theme}-${index}`}
            $confidence={suggestion.confidence}
            $selected={selectedIntention.toLowerCase().includes(suggestion.theme.toLowerCase())}
            $delay={index * 50}
            onClick={() => onSelect(suggestion.theme)}
            title={`Source: ${suggestion.source}, Confidence: ${Math.round(suggestion.confidence * 100)}%`}
          >
            <ConfidenceDot $confidence={suggestion.confidence} />
            {suggestion.theme}
          </SuggestionChip>
        ))}
      </ChipContainer>

      {selectedIntention && (
        <SelectedDisplay>
          Current intention: <span>{selectedIntention}</span>
        </SelectedDisplay>
      )}
    </Container>
  );
}
