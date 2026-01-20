'use client';

import React, { useState, useRef, useEffect, forwardRef, useImperativeHandle } from 'react';
import styled from 'styled-components';
import { classifyQuery, type ClassifiedQuery, type QueryMode } from './lib/queryClassifier';

const Container = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 16px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderMid};
`;

const Prompt = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 14px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.gold};
`;

const InputWrapper = styled.div`
  flex: 1;
  position: relative;
`;

const Input = styled.input`
  width: 100%;
  padding: 6px 0;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 14px;
  font-weight: 500;
  letter-spacing: 0.02em;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.gold};
  caret-color: ${({ theme }) => theme.colors.gold};
  text-transform: uppercase;

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
    text-transform: none;
  }

  &:focus {
    outline: none;
  }
`;

const SuggestionsDropdown = styled.div`
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  margin-top: 4px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  z-index: 1000;
  max-height: 200px;
  overflow-y: auto;
`;

const Suggestion = styled.div<{ $active: boolean }>`
  padding: 8px 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  color: ${({ $active, theme }) => ($active ? theme.colors.gold : theme.colors.textBase)};
  background: ${({ $active, theme }) => ($active ? theme.colors.bgRaised : 'transparent')};
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const FunctionKeys = styled.div`
  display: flex;
  gap: 12px;
  flex-shrink: 0;
`;

const FKey = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  letter-spacing: 0.02em;

  strong {
    color: ${({ theme }) => theme.colors.textDim};
    font-weight: 600;
  }
`;

const ErrorMessage = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: #ff6b6b;
  margin-left: 8px;
`;

// Mode badge colors for different query modes
const MODE_COLORS: Record<QueryMode, string> = {
  data: '#4b8cd4',      // Blue
  calculation: '#d4a84b', // Gold
  tutor: '#8cd44b',     // Green
  visualization: '#d44b8c', // Pink
  scenario: '#d4754b',  // Orange
  action: '#4bd4a8',    // Teal
};

const ModeBadgeContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
`;

const ModeBadge = styled.span<{ $mode: QueryMode }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.08em;
  padding: 3px 8px;
  border-radius: 2px;
  background: ${({ $mode }) => MODE_COLORS[$mode]}22;
  color: ${({ $mode }) => MODE_COLORS[$mode]};
  border: 1px solid ${({ $mode }) => MODE_COLORS[$mode]}44;
  text-transform: uppercase;
`;

const PackGlyph = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  opacity: 0.7;
`;

/**
 * Get a glyph for the suggested pack
 */
function getPackGlyph(pack: string): string {
  const packGlyphs: Record<string, string> = {
    'bs-engine': '\u0394', // Delta
    'greeks': '\u03B3',    // Gamma
    'monte-carlo': '\u221E', // Infinity
    'correlation': '\u03C1', // Rho
  };
  return packGlyphs[pack] || '\u25CF'; // Default circle
}

export interface AtlasCommandBarRef {
  focus: () => void;
  clear: () => void;
  setInput: (value: string) => void;
}

interface AtlasCommandBarProps {
  onExecute: (command: string) => { success: boolean; error?: string };
  onHistoryPrev: () => string | null;
  onHistoryNext: () => string | null;
  getSuggestions: (input: string) => string[];
  onInputChange?: (value: string) => void;
}

export const AtlasCommandBar = forwardRef<AtlasCommandBarRef, AtlasCommandBarProps>(
  function AtlasCommandBar({ onExecute, onHistoryPrev, onHistoryNext, getSuggestions, onInputChange }, ref) {
    const [value, setValue] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [activeSuggestion, setActiveSuggestion] = useState(0);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [liveClassification, setLiveClassification] = useState<ClassifiedQuery | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    useImperativeHandle(ref, () => ({
      focus: () => inputRef.current?.focus(),
      clear: () => {
        setValue('');
        setError(null);
        setSuggestions([]);
        setLiveClassification(null);
      },
      setInput: (val: string) => {
        setValue(val);
        setError(null);
      },
    }));

    useEffect(() => {
      if (value.length > 0) {
        const newSuggestions = getSuggestions(value);
        setSuggestions(newSuggestions);
        setShowSuggestions(newSuggestions.length > 0);
        setActiveSuggestion(0);
      } else {
        setSuggestions([]);
        setShowSuggestions(false);
      }
    }, [value, getSuggestions]);

    // Notify parent of input changes (for anticipation engine)
    useEffect(() => {
      onInputChange?.(value);
    }, [value, onInputChange]);

    // Debounced live classification as user types
    useEffect(() => {
      if (value.length < 2) {
        setLiveClassification(null);
        return;
      }

      const timeout = setTimeout(() => {
        const classified = classifyQuery(value);
        setLiveClassification(classified);
      }, 150);

      return () => clearTimeout(timeout);
    }, [value]);

    const handleSubmit = () => {
      if (!value.trim()) return;

      const result = onExecute(value);
      if (result.success) {
        setValue('');
        setError(null);
      } else {
        setError(result.error || 'Unknown error');
      }
      setShowSuggestions(false);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === 'Enter') {
        if (showSuggestions && suggestions[activeSuggestion]) {
          // Complete with suggestion
          const parts = value.trim().split(/\s+/);
          if (parts.length > 1) {
            setValue(parts[0] + ' ' + suggestions[activeSuggestion]);
          } else {
            setValue(suggestions[activeSuggestion]);
          }
          setShowSuggestions(false);
        } else {
          handleSubmit();
        }
        return;
      }

      if (e.key === 'Tab' && showSuggestions && suggestions[activeSuggestion]) {
        e.preventDefault();
        const parts = value.trim().split(/\s+/);
        if (parts.length > 1) {
          setValue(parts[0] + ' ' + suggestions[activeSuggestion]);
        } else {
          setValue(suggestions[activeSuggestion]);
        }
        setShowSuggestions(false);
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (showSuggestions) {
          setActiveSuggestion((prev) => Math.max(0, prev - 1));
        } else {
          const prev = onHistoryPrev();
          if (prev !== null) setValue(prev);
        }
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (showSuggestions) {
          setActiveSuggestion((prev) => Math.min(suggestions.length - 1, prev + 1));
        } else {
          const next = onHistoryNext();
          if (next !== null) setValue(next);
        }
        return;
      }

      if (e.key === 'Escape') {
        if (showSuggestions) {
          setShowSuggestions(false);
        } else {
          setValue('');
          setError(null);
        }
        return;
      }
    };

    return (
      <Container>
        <Prompt>&gt;</Prompt>
        <InputWrapper>
          <Input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError(null);
            }}
            onKeyDown={handleKeyDown}
            onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
            placeholder="Enter command... (QUOTE AAPL, WATCH, CHART BTCUSDT, NEWS, MATRIX)"
            autoComplete="off"
            spellCheck={false}
          />
          {showSuggestions && (
            <SuggestionsDropdown>
              {suggestions.map((suggestion, i) => (
                <Suggestion
                  key={suggestion}
                  $active={i === activeSuggestion}
                  onMouseDown={() => {
                    const parts = value.trim().split(/\s+/);
                    if (parts.length > 1) {
                      setValue(parts[0] + ' ' + suggestion);
                    } else {
                      setValue(suggestion);
                    }
                    setShowSuggestions(false);
                    inputRef.current?.focus();
                  }}
                >
                  {suggestion}
                </Suggestion>
              ))}
            </SuggestionsDropdown>
          )}
        </InputWrapper>
        {error && <ErrorMessage>{error}</ErrorMessage>}
        {liveClassification && (
          <ModeBadgeContainer>
            {liveClassification.suggestedPack && (
              <PackGlyph>{getPackGlyph(liveClassification.suggestedPack)}</PackGlyph>
            )}
            <ModeBadge $mode={liveClassification.mode}>
              {liveClassification.mode}
            </ModeBadge>
          </ModeBadgeContainer>
        )}
        <FunctionKeys>
          <FKey><strong>F1</strong>:HELP</FKey>
          <FKey><strong>F2</strong>:CMD</FKey>
          <FKey><strong>F5</strong>:REF</FKey>
          <FKey><strong>F8</strong>:NEWS</FKey>
        </FunctionKeys>
      </Container>
    );
  }
);
