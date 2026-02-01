'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import {
  fetchConsecratePlaybook,
  startConsecrateRun,
  type ConsecrateExecutionMode,
  type ConsecrateTemplateId,
} from '../../../../lib/api/consecrate';

interface ConsecratePanelProps {
  open: boolean;
  onClose: () => void;
  projectId?: string | null;
  documentId?: string | null;
  seedName?: string | null;
  content?: string;
}

const rise = keyframes`
  from { opacity: 0; transform: translateY(12px); }
  to { opacity: 1; transform: translateY(0); }
`;

const Overlay = styled.div<{ $open: boolean }>`
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(2px);
  opacity: ${({ $open }) => ($open ? 1 : 0)};
  pointer-events: ${({ $open }) => ($open ? 'auto' : 'none')};
  transition: opacity 0.2s ease;
  z-index: 40;
`;

const Panel = styled.aside<{ $open: boolean }>`
  position: absolute;
  top: 60px;
  right: 20px;
  bottom: 20px;
  width: min(380px, 92vw);
  background: linear-gradient(180deg, rgba(8, 8, 10, 0.96), rgba(5, 5, 6, 0.98));
  border: 1px solid rgba(212, 168, 75, 0.35);
  border-radius: 12px;
  box-shadow: 0 22px 60px rgba(0, 0, 0, 0.55);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  transform: translateY(${({ $open }) => ($open ? '0' : '10px')});
  opacity: ${({ $open }) => ($open ? 1 : 0)};
  transition: all 0.2s ease;
  animation: ${rise} 0.2s ease;
`;

const Header = styled.div`
  padding: 16px 18px 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const Title = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 13px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
`;

const CloseButton = styled.button`
  width: 24px;
  height: 24px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  color: rgba(255, 255, 255, 0.6);
  font-size: 12px;
  transition: all 0.2s ease;

  &:hover {
    border-color: rgba(212, 168, 75, 0.6);
    color: rgba(212, 168, 75, 0.9);
  }
`;

const Section = styled.div`
  padding: 14px 18px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
`;

const SectionTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 10px;
`;

const ChipRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

const Chip = styled.div`
  padding: 4px 8px;
  border-radius: 999px;
  border: 1px solid rgba(212, 168, 75, 0.4);
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: rgba(212, 168, 75, 0.9);
  text-transform: uppercase;
  letter-spacing: 0.08em;
`;

const TemplateGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
`;

const TemplateCard = styled.button<{ $active: boolean }>`
  padding: 10px;
  border-radius: 8px;
  border: 1px solid ${({ $active }) => ($active ? 'rgba(212, 168, 75, 0.6)' : 'rgba(255, 255, 255, 0.08)')};
  background: ${({ $active }) => ($active ? 'rgba(212, 168, 75, 0.14)' : 'rgba(0, 0, 0, 0.4)')};
  text-align: left;
  transition: all 0.2s ease;

  &:hover {
    border-color: rgba(212, 168, 75, 0.6);
  }
`;

const TemplateName = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textBase};
  text-transform: uppercase;
  letter-spacing: 0.12em;
`;

const TemplateMeta = styled.div`
  margin-top: 6px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textDim};
  line-height: 1.4;
`;

const ToggleRow = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 10px;
`;

const ToggleButton = styled.button<{ $active: boolean }>`
  flex: 1;
  padding: 6px 10px;
  border-radius: 8px;
  border: 1px solid ${({ $active }) => ($active ? 'rgba(212, 168, 75, 0.6)' : 'rgba(255, 255, 255, 0.12)')};
  background: ${({ $active }) => ($active ? 'rgba(212, 168, 75, 0.18)' : 'transparent')};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.12em;
  color: ${({ $active }) => ($active ? 'rgba(212, 168, 75, 0.95)' : 'rgba(255,255,255,0.6)')};
`;

const PriceRow = styled.div`
  margin-top: 12px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const PriceValue = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 14px;
  color: ${({ theme }) => theme.colors.gold};
`;

const StatusMessage = styled.div<{ $tone: 'success' | 'error' }>`
  margin-top: 10px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 10px;
  color: ${({ theme, $tone }) =>
    $tone === 'error' ? theme.colors.crimson : theme.colors.gold};
`;

const CheckboxRow = styled.label`
  margin-top: 10px;
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const Checkbox = styled.input`
  accent-color: ${({ theme }) => theme.colors.gold};
`;

const Footer = styled.div`
  margin-top: auto;
  padding: 14px 18px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  gap: 8px;
`;

const PrimaryButton = styled.button`
  flex: 1;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid rgba(212, 168, 75, 0.6);
  background: rgba(212, 168, 75, 0.2);
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
  transition: all 0.2s ease;

  &:hover {
    background: rgba(212, 168, 75, 0.3);
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

const SecondaryButton = styled.button`
  flex: 1;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: transparent;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: rgba(255, 255, 255, 0.7);
  transition: all 0.2s ease;

  &:hover {
    border-color: rgba(212, 168, 75, 0.4);
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const templates: Array<{ id: ConsecrateTemplateId; name: string; note: string }> = [
  { id: 'mvp', name: 'MVP App', note: 'Scaffold + backlog + README.' },
  { id: 'obsidian', name: 'Obsidian Vault', note: 'Vault + daily ritual templates.' },
  { id: 'finance', name: 'Financial Model', note: 'Assumptions + sensitivity.' },
  { id: 'brief', name: 'Agent Brief', note: 'SOP + checklist + handoff.' },
  { id: 'pitch', name: 'Pitch Deck', note: 'Outline + speaker notes.' },
];

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ConsecratePanel({
  open,
  onClose,
  projectId,
  documentId,
  seedName,
  content,
}: ConsecratePanelProps) {
  const [executionMode, setExecutionMode] = useState<ConsecrateExecutionMode>('cloud');
  const [includeIteration, setIncludeIteration] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<ConsecrateTemplateId>('mvp');
  const [isWorking, setIsWorking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const price = useMemo(() => {
    const base = executionMode === 'cloud' ? 0.99 : 0.49;
    return includeIteration ? base + 0.2 : base;
  }, [executionMode, includeIteration]);

  useEffect(() => {
    if (open) return;
    setStatusMessage(null);
    setErrorMessage(null);
    setIsWorking(false);
  }, [open]);

  const handleConsecrate = useCallback(async () => {
    if (isWorking) return;

    setErrorMessage(null);
    setStatusMessage(null);
    setIsWorking(true);

    try {
      if (executionMode === 'cloud') {
        const run = await startConsecrateRun({
          template_id: selectedTemplate,
          execution_mode: executionMode,
          include_iteration: includeIteration,
          project_id: projectId ?? undefined,
          document_id: documentId ?? undefined,
          seed_name: seedName ?? undefined,
          content: content?.trim() || undefined,
          price_usd: price,
        });
        setStatusMessage(`Run queued: ${run.run_id}`);
        return;
      }

      const download = await fetchConsecratePlaybook({
        template_id: selectedTemplate,
        include_iteration: includeIteration,
      });
      triggerDownload(download.blob, download.filename);
      setStatusMessage(`Playbook downloaded: ${download.filename}`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Consecration failed');
    } finally {
      setIsWorking(false);
    }
  }, [
    content,
    documentId,
    executionMode,
    includeIteration,
    isWorking,
    price,
    projectId,
    seedName,
    selectedTemplate,
  ]);

  const primaryLabel =
    executionMode === 'cloud'
      ? isWorking
        ? 'Queuing...'
        : 'Consecrate'
      : isWorking
        ? 'Preparing...'
        : 'Download Playbook';

  return (
    <Overlay $open={open} onClick={onClose}>
      <Panel $open={open} onClick={(e) => e.stopPropagation()}>
        <Header>
          <Title>Consecrate</Title>
          <CloseButton type="button" onClick={onClose}>
            ✕
          </CloseButton>
        </Header>

        <Section>
          <SectionTitle>Export Scripture (Free)</SectionTitle>
          <ChipRow>
            <Chip>PDF</Chip>
            <Chip>Markdown</Chip>
            <Chip>JSON</Chip>
            <Chip>LLM Pack</Chip>
          </ChipRow>
        </Section>

        <Section>
          <SectionTitle>Consecrate Workflow</SectionTitle>
          <TemplateGrid>
            {templates.map((template) => (
              <TemplateCard
                key={template.id}
                $active={selectedTemplate === template.id}
                onClick={() => setSelectedTemplate(template.id)}
                type="button"
              >
                <TemplateName>{template.name}</TemplateName>
                <TemplateMeta>{template.note}</TemplateMeta>
              </TemplateCard>
            ))}
          </TemplateGrid>

          <ToggleRow>
            <ToggleButton
              $active={executionMode === 'cloud'}
              onClick={() => setExecutionMode('cloud')}
              type="button"
            >
              Cloud Agent
            </ToggleButton>
            <ToggleButton
              $active={executionMode === 'local'}
              onClick={() => setExecutionMode('local')}
              type="button"
            >
              Local Playbook
            </ToggleButton>
          </ToggleRow>

          <CheckboxRow>
            <Checkbox
              type="checkbox"
              checked={includeIteration}
              onChange={(e) => setIncludeIteration(e.target.checked)}
            />
            Include Iteration Loop (+$0.20)
          </CheckboxRow>

          <PriceRow>
            <span>Price</span>
            <PriceValue>${price.toFixed(2)}</PriceValue>
          </PriceRow>

          {(statusMessage || errorMessage) && (
            <StatusMessage $tone={errorMessage ? 'error' : 'success'} role="status">
              {errorMessage ?? statusMessage}
            </StatusMessage>
          )}
        </Section>

        <Footer>
          <SecondaryButton type="button" onClick={onClose}>
            Dismiss
          </SecondaryButton>
          <PrimaryButton type="button" onClick={handleConsecrate} disabled={isWorking}>
            {primaryLabel}
          </PrimaryButton>
        </Footer>
      </Panel>
    </Overlay>
  );
}
