'use client';

import { useCallback, useEffect, useRef } from 'react';
import styled from 'styled-components';
import type { Document, CanonMode } from './types';

interface CanonEditorProps {
  document: Document;
  content: string;
  onChange: (content: string) => void;
  onSave: () => void;
  isDirty: boolean;
  mode: CanonMode;
  onModeChange: (mode: CanonMode) => void;
}

const Container = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  background: ${({ theme }) => theme.colors.bgBase};
`;

const Toolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const ToolbarLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const ToolbarRight = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const DocumentTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
`;

const DocumentType = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  margin-left: 8px;
`;

const ModeToggle = styled.div`
  display: flex;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  overflow: hidden;
`;

const ModeButton = styled.button<{ $active?: boolean }>`
  padding: 4px 10px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  background: ${({ theme, $active }) =>
    $active ? theme.colors.gold + '22' : 'transparent'};
  color: ${({ theme, $active }) =>
    $active ? theme.colors.gold : theme.colors.textDim};
  border: none;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    color: ${({ theme }) => theme.colors.textBase};
  }

  &:not(:last-child) {
    border-right: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  }
`;

const SaveButton = styled.button<{ $dirty?: boolean }>`
  padding: 4px 12px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  background: ${({ theme, $dirty }) =>
    $dirty ? theme.colors.gold : 'transparent'};
  color: ${({ theme, $dirty }) =>
    $dirty ? theme.colors.bgVoid : theme.colors.textDim};
  border: 1px solid ${({ theme, $dirty }) =>
    $dirty ? theme.colors.gold : theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: ${({ $dirty }) => $dirty ? 'pointer' : 'default'};
  opacity: ${({ $dirty }) => $dirty ? 1 : 0.5};
  transition: all 0.15s ease;

  &:hover:enabled {
    box-shadow: ${({ theme, $dirty }) => $dirty ? theme.shadows.goldGlow : 'none'};
  }
`;

const EditorWrapper = styled.div`
  flex: 1;
  display: flex;
  overflow: hidden;
`;

const LineNumbers = styled.div`
  width: 48px;
  padding: 16px 8px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-right: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  line-height: 1.6;
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: right;
  overflow: hidden;
  user-select: none;
`;

const TextArea = styled.textarea`
  flex: 1;
  padding: 16px;
  background: ${({ theme }) => theme.colors.bgBase};
  border: none;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  line-height: 1.6;
  color: ${({ theme }) => theme.colors.textBase};
  resize: none;
  outline: none;
  overflow-y: auto;

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
    font-style: italic;
  }

  &::-webkit-scrollbar {
    width: 8px;
  }

  &::-webkit-scrollbar-track {
    background: ${({ theme }) => theme.colors.bgSurface};
  }

  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
    border-radius: 4px;
  }
`;

const OutlineView = styled.div`
  flex: 1;
  padding: 16px;
  overflow-y: auto;
`;

const OutlineSection = styled.div`
  margin-bottom: 16px;
`;

const OutlineSectionTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
  padding-bottom: 8px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  margin-bottom: 8px;
`;

const OutlineItem = styled.div`
  padding: 8px 12px;
  margin-bottom: 4px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const ReviewPanel = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
`;

const ReviewHeader = styled.div`
  padding: 12px 16px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const ReviewTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  margin-bottom: 4px;
`;

const ReviewStats = styled.div`
  display: flex;
  gap: 16px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ReviewContent = styled.div`
  flex: 1;
  padding: 16px;
  overflow-y: auto;
`;

const ReviewSection = styled.div`
  margin-bottom: 24px;
`;

const ReviewSectionTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  margin-bottom: 8px;
`;

const ReviewNote = styled.div<{ $type: 'info' | 'warning' | 'error' }>`
  padding: 8px 12px;
  margin-bottom: 8px;
  background: ${({ theme, $type }) =>
    $type === 'error' ? theme.colors.crimson + '15' :
    $type === 'warning' ? theme.colors.gold + '15' :
    theme.colors.steel + '15'};
  border-left: 3px solid ${({ theme, $type }) =>
    $type === 'error' ? theme.colors.crimson :
    $type === 'warning' ? theme.colors.gold :
    theme.colors.steel};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

const MODES: { value: CanonMode; label: string }[] = [
  { value: 'write', label: 'Write' },
  { value: 'outline', label: 'Outline' },
  { value: 'review', label: 'Review' },
];

// Parse screenplay elements for outline view
function parseScreenplay(content: string) {
  const lines = content.split('\n');
  const scenes: { type: string; text: string; line: number }[] = [];

  lines.forEach((line, index) => {
    const trimmed = line.trim();

    // Scene headings (INT./EXT.)
    if (/^(INT\.|EXT\.|INT\/EXT\.)/.test(trimmed)) {
      scenes.push({ type: 'scene', text: trimmed, line: index + 1 });
    }
    // Character names (all caps, not actions)
    else if (/^[A-Z][A-Z\s]+$/.test(trimmed) && trimmed.length > 1 && !trimmed.includes('(')) {
      scenes.push({ type: 'character', text: trimmed, line: index + 1 });
    }
    // Transitions (FADE IN, CUT TO, etc.)
    else if (/^(FADE|CUT|DISSOLVE|WIPE|SMASH)/.test(trimmed)) {
      scenes.push({ type: 'transition', text: trimmed, line: index + 1 });
    }
  });

  return scenes;
}

// Generate review notes (simulated)
function generateReviewNotes(content: string) {
  const notes: { type: 'info' | 'warning' | 'error'; text: string }[] = [];
  const wordCount = content.split(/\s+/).filter(Boolean).length;

  if (wordCount > 3000) {
    notes.push({ type: 'warning', text: 'Document exceeds typical scene length. Consider breaking into multiple scenes.' });
  }

  if (content.includes('(beat)')) {
    notes.push({ type: 'info', text: 'Contains beat notation - ensure timing is appropriate for the moment.' });
  }

  if (!/^(INT\.|EXT\.)/.test(content.trim())) {
    notes.push({ type: 'warning', text: 'Document doesn\'t start with a scene heading (INT./EXT.)' });
  }

  const longParagraphs = content.split('\n\n').filter(p => p.split(/\s+/).length > 50);
  if (longParagraphs.length > 0) {
    notes.push({ type: 'info', text: `${longParagraphs.length} action block(s) may be too dense. Consider breaking up.` });
  }

  return notes;
}

export function CanonEditor({
  document,
  content,
  onChange,
  onSave,
  isDirty,
  mode,
  onModeChange,
}: CanonEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);

  const lineCount = content.split('\n').length;

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        onSave();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onSave]);

  // Sync scroll between textarea and line numbers
  const handleScroll = useCallback(() => {
    if (textareaRef.current && lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  }, []);

  const handleChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value);
  }, [onChange]);

  const outlineElements = mode === 'outline' ? parseScreenplay(content) : [];
  const reviewNotes = mode === 'review' ? generateReviewNotes(content) : [];
  const wordCount = content.split(/\s+/).filter(Boolean).length;
  const charCount = content.length;

  return (
    <Container>
      <Toolbar>
        <ToolbarLeft>
          <DocumentTitle>
            {document.name}
            <DocumentType>{document.type.replace('_', ' ')}</DocumentType>
          </DocumentTitle>
        </ToolbarLeft>

        <ToolbarRight>
          <ModeToggle>
            {MODES.map(({ value, label }) => (
              <ModeButton
                key={value}
                $active={mode === value}
                onClick={() => onModeChange(value)}
              >
                {label}
              </ModeButton>
            ))}
          </ModeToggle>

          <SaveButton
            $dirty={isDirty}
            onClick={onSave}
            disabled={!isDirty}
          >
            {isDirty ? 'Save' : 'Saved'}
          </SaveButton>
        </ToolbarRight>
      </Toolbar>

      {mode === 'write' && (
        <EditorWrapper>
          <LineNumbers ref={lineNumbersRef}>
            {Array.from({ length: lineCount }, (_, i) => (
              <div key={i + 1}>{i + 1}</div>
            ))}
          </LineNumbers>
          <TextArea
            ref={textareaRef}
            value={content}
            onChange={handleChange}
            onScroll={handleScroll}
            placeholder="Start writing..."
            spellCheck={false}
          />
        </EditorWrapper>
      )}

      {mode === 'outline' && (
        <OutlineView>
          {['scene', 'character', 'transition'].map((type) => {
            const items = outlineElements.filter((e) => e.type === type);
            if (items.length === 0) return null;

            return (
              <OutlineSection key={type}>
                <OutlineSectionTitle>
                  {type === 'scene' ? 'Scenes' : type === 'character' ? 'Characters' : 'Transitions'}
                  {' '}({items.length})
                </OutlineSectionTitle>
                {items.map((item, i) => (
                  <OutlineItem key={i}>
                    <span style={{ opacity: 0.5, marginRight: 8 }}>L{item.line}</span>
                    {item.text}
                  </OutlineItem>
                ))}
              </OutlineSection>
            );
          })}
          {outlineElements.length === 0 && (
            <ReviewNote $type="info">
              No screenplay elements detected. This view works best with properly formatted screenplays.
            </ReviewNote>
          )}
        </OutlineView>
      )}

      {mode === 'review' && (
        <ReviewPanel>
          <ReviewHeader>
            <ReviewTitle>Document Review</ReviewTitle>
            <ReviewStats>
              <span>{wordCount} words</span>
              <span>{charCount} characters</span>
              <span>{lineCount} lines</span>
            </ReviewStats>
          </ReviewHeader>

          <ReviewContent>
            <ReviewSection>
              <ReviewSectionTitle>Notes ({reviewNotes.length})</ReviewSectionTitle>
              {reviewNotes.map((note, i) => (
                <ReviewNote key={i} $type={note.type}>
                  {note.text}
                </ReviewNote>
              ))}
              {reviewNotes.length === 0 && (
                <ReviewNote $type="info">
                  No issues detected. Document looks good!
                </ReviewNote>
              )}
            </ReviewSection>

            <ReviewSection>
              <ReviewSectionTitle>Run Continuity Check</ReviewSectionTitle>
              <ReviewNote $type="info">
                Click the 🤖 button to hire the Canon Continuity Checker agent for a thorough analysis.
              </ReviewNote>
            </ReviewSection>
          </ReviewContent>
        </ReviewPanel>
      )}
    </Container>
  );
}
