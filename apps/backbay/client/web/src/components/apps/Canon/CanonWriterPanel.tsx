'use client';

import { useMemo, useState, useEffect } from 'react';
import styled from 'styled-components';
import type { CanonProject, Document, OutlineItem, WriterTemplate, DocumentRevision } from './types';
import { diffLines } from './utils/diff';

interface CanonWriterPanelProps {
  project: CanonProject | null;
  document: Document | null;
  templates: WriterTemplate[];
  onCreateFromTemplate: (template: WriterTemplate) => void;
  onApplyTemplate: (documentId: string, template: WriterTemplate, mode: 'replace' | 'append') => void;
  onAddOutlineItem: (documentId: string) => void;
  onUpdateOutlineItem: (documentId: string, outlineItemId: string, updates: Partial<OutlineItem>) => void;
  onDeleteOutlineItem: (documentId: string, outlineItemId: string) => void;
  onExpandOutline: (documentId: string, mode: 'replace' | 'append') => void;
  onRestoreRevision: (documentId: string, revisionId: string) => void;
  onExportMarkdown: (document: Document) => void;
  onExportPdf: (document: Document) => void;
  onClose: () => void;
}

const Panel = styled.aside`
  width: 360px;
  max-width: 90vw;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-left: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  flex-direction: column;
  box-shadow: -8px 0 24px rgba(0, 0, 0, 0.35);
`;

const Header = styled.div`
  padding: 14px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Title = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
`;

const CloseButton = styled.button`
  font-size: 16px;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;

  &:hover {
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const Content = styled.div`
  flex: 1;
  overflow-y: auto;
`;

const Section = styled.section`
  padding: 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const SectionTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  margin-bottom: 12px;
`;

const TemplateGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
`;

const TemplateCard = styled.button<{ $active: boolean }>`
  text-align: left;
  padding: 10px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  border: 1px solid ${({ theme, $active }) =>
    $active ? theme.colors.gold : theme.colors.borderSubtle};
  background: ${({ theme, $active }) =>
    $active ? theme.colors.gold + '1a' : theme.colors.bgVoid};
  color: ${({ theme }) => theme.colors.textBase};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const TemplateName = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.medium};
`;

const TemplateDescription = styled.div`
  margin-top: 6px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  line-height: 1.4;
`;

const ButtonRow = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 12px;
`;

const ActionButton = styled.button<{ $primary?: boolean }>`
  flex: 1;
  padding: 8px 10px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  border: 1px solid ${({ theme, $primary }) =>
    $primary ? theme.colors.gold : theme.colors.borderSubtle};
  background: ${({ theme, $primary }) =>
    $primary ? theme.colors.gold : 'transparent'};
  color: ${({ theme, $primary }) =>
    $primary ? theme.colors.bgVoid : theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

const OutlineItemCard = styled.div`
  padding: 10px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
  margin-bottom: 10px;
`;

const OutlineInput = styled.input`
  width: 100%;
  padding: 6px 8px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  background: ${({ theme }) => theme.colors.bgBase};
  color: ${({ theme }) => theme.colors.textBase};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
`;

const OutlineTextarea = styled.textarea`
  width: 100%;
  min-height: 60px;
  margin-top: 8px;
  padding: 6px 8px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  background: ${({ theme }) => theme.colors.bgBase};
  color: ${({ theme }) => theme.colors.textBase};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  resize: vertical;
`;

const OutlineActions = styled.div`
  display: flex;
  justify-content: flex-end;
  margin-top: 6px;
`;

const OutlineDelete = styled.button`
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.crimson};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  cursor: pointer;
`;

const EmptyState = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textMuted};
  padding: 12px 0;
`;

const ExportButtons = styled.div`
  display: flex;
  gap: 8px;
`;

const RevisionList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const RevisionItem = styled.button<{ $active: boolean }>`
  text-align: left;
  padding: 8px 10px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  border: 1px solid ${({ theme, $active }) =>
    $active ? theme.colors.gold : theme.colors.borderSubtle};
  background: ${({ theme, $active }) =>
    $active ? theme.colors.gold + '14' : theme.colors.bgVoid};
  cursor: pointer;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
`;

const RevisionMeta = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const DiffContainer = styled.div`
  margin-top: 10px;
  max-height: 220px;
  overflow-y: auto;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  padding: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
`;

const DiffLineRow = styled.div<{ $type: 'same' | 'add' | 'remove' }>`
  white-space: pre-wrap;
  color: ${({ theme, $type }) =>
    $type === 'add' ? theme.colors.steel : $type === 'remove' ? theme.colors.crimson : theme.colors.textDim};
`;

function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString();
}

export function CanonWriterPanel({
  project,
  document,
  templates,
  onCreateFromTemplate,
  onApplyTemplate,
  onAddOutlineItem,
  onUpdateOutlineItem,
  onDeleteOutlineItem,
  onExpandOutline,
  onRestoreRevision,
  onExportMarkdown,
  onExportPdf,
  onClose,
}: CanonWriterPanelProps) {
  const [selectedTemplateId, setSelectedTemplateId] = useState(templates[0]?.id ?? '');
  const [selectedRevisionId, setSelectedRevisionId] = useState<string | null>(null);

  const selectedTemplate = useMemo(
    () => templates.find((template) => template.id === selectedTemplateId) ?? null,
    [templates, selectedTemplateId]
  );

  const revisions = document?.revisions ?? [];

  useEffect(() => {
    if (!revisions.length) {
      setSelectedRevisionId(null);
      return;
    }
    setSelectedRevisionId((current) => current ?? revisions[0].id);
  }, [revisions]);

  const selectedRevision = revisions.find((rev) => rev.id === selectedRevisionId) ?? null;

  const diff = useMemo(() => {
    if (!selectedRevision || !document) return [];
    return diffLines(selectedRevision.content, document.content);
  }, [document, selectedRevision]);

  const outlineItems = document?.outline ?? [];

  return (
    <Panel>
      <Header>
        <Title>Writer Tools</Title>
        <CloseButton onClick={onClose}>×</CloseButton>
      </Header>
      <Content>
        <Section>
          <SectionTitle>Templates</SectionTitle>
          <TemplateGrid>
            {templates.map((template) => (
              <TemplateCard
                key={template.id}
                $active={template.id === selectedTemplateId}
                onClick={() => setSelectedTemplateId(template.id)}
              >
                <TemplateName>{template.name}</TemplateName>
                <TemplateDescription>{template.description}</TemplateDescription>
              </TemplateCard>
            ))}
          </TemplateGrid>
          <ButtonRow>
            <ActionButton
              $primary
              disabled={!selectedTemplate || !project}
              onClick={() => selectedTemplate && onCreateFromTemplate(selectedTemplate)}
            >
              New Doc
            </ActionButton>
            <ActionButton
              disabled={!selectedTemplate || !document}
              onClick={() =>
                document && selectedTemplate && onApplyTemplate(document.id, selectedTemplate, 'replace')
              }
            >
              Replace
            </ActionButton>
          </ButtonRow>
          <ButtonRow>
            <ActionButton
              disabled={!selectedTemplate || !document}
              onClick={() =>
                document && selectedTemplate && onApplyTemplate(document.id, selectedTemplate, 'append')
              }
            >
              Append
            </ActionButton>
            <ActionButton disabled={!project}>
              {project ? project.name : 'No Project'}
            </ActionButton>
          </ButtonRow>
        </Section>

        <Section>
          <SectionTitle>Outline</SectionTitle>
          {!document && <EmptyState>Select a document to edit its outline.</EmptyState>}
          {document && (
            <>
              {outlineItems.length === 0 && (
                <EmptyState>No outline items yet. Add your first section.</EmptyState>
              )}
              {outlineItems.map((item) => (
                <OutlineItemCard key={item.id}>
                  <OutlineInput
                    value={item.title}
                    onChange={(e) =>
                      onUpdateOutlineItem(document.id, item.id, { title: e.target.value })
                    }
                  />
                  <OutlineTextarea
                    value={item.summary}
                    placeholder="Summary or beats"
                    onChange={(e) =>
                      onUpdateOutlineItem(document.id, item.id, { summary: e.target.value })
                    }
                  />
                  <OutlineActions>
                    <OutlineDelete onClick={() => onDeleteOutlineItem(document.id, item.id)}>
                      Remove
                    </OutlineDelete>
                  </OutlineActions>
                </OutlineItemCard>
              ))}
              <ButtonRow>
                <ActionButton $primary onClick={() => onAddOutlineItem(document.id)}>
                  Add Section
                </ActionButton>
                <ActionButton onClick={() => onExpandOutline(document.id, 'append')}>
                  Expand
                </ActionButton>
              </ButtonRow>
              <ButtonRow>
                <ActionButton onClick={() => onExpandOutline(document.id, 'replace')}>
                  Replace Draft
                </ActionButton>
                <ActionButton disabled>
                  {document.type.replace('_', ' ')}
                </ActionButton>
              </ButtonRow>
            </>
          )}
        </Section>

        <Section>
          <SectionTitle>Export</SectionTitle>
          {!document && <EmptyState>Select a document to export.</EmptyState>}
          {document && (
            <ExportButtons>
              <ActionButton onClick={() => onExportMarkdown(document)}>Markdown</ActionButton>
              <ActionButton onClick={() => onExportPdf(document)}>PDF</ActionButton>
            </ExportButtons>
          )}
        </Section>

        <Section>
          <SectionTitle>Revision History</SectionTitle>
          {!document && <EmptyState>Select a document to review revisions.</EmptyState>}
          {document && revisions.length === 0 && (
            <EmptyState>No saved revisions yet.</EmptyState>
          )}
          {document && revisions.length > 0 && (
            <>
              <RevisionList>
                {revisions.map((revision) => (
                  <RevisionItem
                    key={revision.id}
                    $active={revision.id === selectedRevisionId}
                    onClick={() => setSelectedRevisionId(revision.id)}
                  >
                    <div>Version {revision.version}</div>
                    <RevisionMeta>
                      <span>{revision.word_count} words</span>
                      <span>{formatTimestamp(revision.created_at)}</span>
                    </RevisionMeta>
                  </RevisionItem>
                ))}
              </RevisionList>
              {selectedRevision && (
                <>
                  <ButtonRow>
                    <ActionButton
                      $primary
                      onClick={() => onRestoreRevision(document.id, selectedRevision.id)}
                    >
                      Restore
                    </ActionButton>
                    <ActionButton disabled>
                      {document.version} current
                    </ActionButton>
                  </ButtonRow>
                  <DiffContainer>
                    {diff.map((line, index) => (
                      <DiffLineRow key={`${line.type}-${index}`} $type={line.type}>
                        {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '}
                        {line.value}
                      </DiffLineRow>
                    ))}
                  </DiffContainer>
                </>
              )}
            </>
          )}
        </Section>
      </Content>
    </Panel>
  );
}
