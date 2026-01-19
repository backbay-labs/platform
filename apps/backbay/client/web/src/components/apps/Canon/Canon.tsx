'use client';

// Canon: The Creative Writing Hub
// v2: Seed-based skeleton canvas with intensity-driven UI
// Integrated with useCanonProject for hybrid local+API persistence

import { useState, useCallback, useEffect } from 'react';
import styled from 'styled-components';
import { SkeletonCanvas } from './v2/SkeletonCanvas';
import { SyncIndicator } from './SyncIndicator';
import { useCanonProject } from './useCanonProject';
import { CanonWriterPanel } from './CanonWriterPanel';
import { CanonAgentPanel } from './CanonAgentPanel';
import { CanonCollaborationPanel } from './CanonCollaborationPanel';
import { CANON_TEMPLATES } from './templates';
import type { Seed } from './v2/types';
import type { Document } from './types';

interface CanonProps {
  id: string;
}

const Container = styled.div`
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: ${({ theme }) => theme.colors.bgVoid};
  overflow: hidden;
  position: relative;
`;

const SyncIndicatorWrapper = styled.div`
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 100;
`;

const ConflictOverlay = styled.div`
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 200;
`;

const ConflictModal = styled.div`
  width: min(420px, 90vw);
  padding: 20px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.4);
`;

const ConflictTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
  margin-bottom: 8px;
`;

const ConflictText = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
  margin-bottom: 16px;
  line-height: 1.4;
`;

const ConflictActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
`;

const ConflictButton = styled.button<{ $primary?: boolean }>`
  padding: 6px 12px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  background: ${({ theme, $primary }) =>
    $primary ? theme.colors.gold : 'transparent'};
  color: ${({ theme, $primary }) =>
    $primary ? theme.colors.bgVoid : theme.colors.textDim};
  border: 1px solid ${({ theme, $primary }) =>
    $primary ? theme.colors.gold : theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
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

const PanelDock = styled.div`
  position: absolute;
  top: 0;
  right: 0;
  height: 100%;
  display: flex;
  gap: 0;
  pointer-events: none;
  z-index: 150;
`;

const PanelSlot = styled.div`
  height: 100%;
  pointer-events: auto;
`;

function sanitizeFilename(name: string): string {
  const trimmed = name.trim().toLowerCase();
  const cleaned = trimmed.replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  return cleaned || 'canon-document';
}

function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function Canon({ id }: CanonProps) {
  const [state, actions] = useCanonProject();
  const [seed, setSeed] = useState<Seed | null>(null);
  const [isResolving, setIsResolving] = useState(false);

  // Get current document content from project state
  const currentDocumentId = state.selectedDocumentId;
  const currentDocument = state.currentDocument;
  const initialContent = currentDocument?.content ?? '';
  const conflict = state.syncState.conflict;

  const handleSeedPlant = useCallback((newSeed: Seed) => {
    console.log('[Canon] Seed planted:', newSeed.name);
    setSeed(newSeed);

    // Create a new document for this seed if we don't have one selected
    if (!currentDocumentId && state.currentProject) {
      actions.createDocument(newSeed.name, 'script');
    }
  }, [currentDocumentId, state.currentProject, actions]);

  const handleContentChange = useCallback((newContent: string) => {
    // Use the project's updateDocumentContent which triggers debounced sync
    if (currentDocumentId) {
      actions.updateDocumentContent(currentDocumentId, newContent);
    }
  }, [currentDocumentId, actions]);

  const handleResolveConflict = useCallback(async (resolution: 'use_remote' | 'keep_local' | 'create_copy') => {
    setIsResolving(true);
    try {
      await actions.resolveConflict(resolution);
    } finally {
      setIsResolving(false);
    }
  }, [actions]);

  const handleExportMarkdown = useCallback((document: Document) => {
    if (typeof window === 'undefined') return;
    const filename = `${sanitizeFilename(document.name)}.md`;
    downloadTextFile(filename, document.content, 'text/markdown;charset=utf-8');
  }, []);

  const handleExportPdf = useCallback((document: Document) => {
    if (typeof window === 'undefined') return;
    const preview = window.open('', '_blank', 'noopener,noreferrer,width=900,height=700');
    if (!preview) return;
    const title = escapeHtml(document.name || 'Canon Export');
    const content = escapeHtml(document.content);
    preview.document.write(`<!DOCTYPE html>
      <html>
        <head>
          <title>${title}</title>
          <style>
            body { font-family: "Georgia", serif; padding: 32px; color: #0f1012; }
            h1 { font-size: 22px; margin-bottom: 16px; }
            pre { white-space: pre-wrap; font-family: "Georgia", serif; font-size: 14px; line-height: 1.6; }
          </style>
        </head>
        <body>
          <h1>${title}</h1>
          <pre>${content}</pre>
        </body>
      </html>`);
    preview.document.close();
    preview.focus();
    preview.print();
  }, []);

  // Auto-select first document if none selected and project has documents
  useEffect(() => {
    if (!currentDocumentId && state.currentProject?.documents.length) {
      actions.selectDocument(state.currentProject.documents[0].id);
    }
  }, [currentDocumentId, state.currentProject, actions]);

  return (
    <Container>
      <SyncIndicatorWrapper>
        <SyncIndicator
          isSyncing={state.syncState.isSyncing}
          pendingChanges={state.syncState.pendingChanges}
          syncError={state.syncState.syncError}
          lastSyncedAt={state.syncState.lastSyncedAt}
        />
      </SyncIndicatorWrapper>

      {conflict && (
        <ConflictOverlay>
          <ConflictModal>
            <ConflictTitle>Sync Conflict</ConflictTitle>
            <ConflictText>
              {conflict.local.name} was updated elsewhere while you were editing.
              Choose how to resolve the conflict.
            </ConflictText>
            <ConflictActions>
              <ConflictButton onClick={actions.dismissConflict} disabled={isResolving}>
                Dismiss
              </ConflictButton>
              <ConflictButton onClick={() => handleResolveConflict('use_remote')} disabled={isResolving}>
                Use Server
              </ConflictButton>
              <ConflictButton $primary onClick={() => handleResolveConflict('keep_local')} disabled={isResolving}>
                Keep Mine
              </ConflictButton>
              <ConflictButton onClick={() => handleResolveConflict('create_copy')} disabled={isResolving}>
                Save Copy
              </ConflictButton>
            </ConflictActions>
          </ConflictModal>
        </ConflictOverlay>
      )}

      <SkeletonCanvas
        seed={seed}
        onSeedPlant={handleSeedPlant}
        onContentChange={handleContentChange}
        initialContent={initialContent}
        projectId={state.currentProject?.id ?? null}
        documentId={currentDocumentId}
        onOpenWriterPanel={actions.toggleWriterPanel}
        onOpenAgentPanel={actions.toggleAgentPanel}
        onOpenCollaborationPanel={actions.toggleCollaborationPanel}
        onSelectionChange={actions.setCommentAnchor}
      />

      <PanelDock>
        {state.showWriterPanel && (
          <PanelSlot>
            <CanonWriterPanel
              project={state.currentProject}
              document={currentDocument}
              templates={CANON_TEMPLATES}
              onCreateFromTemplate={actions.createDocumentFromTemplate}
              onApplyTemplate={actions.applyTemplateToDocument}
              onAddOutlineItem={actions.addOutlineItem}
              onUpdateOutlineItem={actions.updateOutlineItem}
              onDeleteOutlineItem={actions.deleteOutlineItem}
              onExpandOutline={actions.expandOutlineToDraft}
              onRestoreRevision={actions.restoreRevision}
              onExportMarkdown={handleExportMarkdown}
              onExportPdf={handleExportPdf}
              onClose={actions.toggleWriterPanel}
            />
          </PanelSlot>
        )}
        {state.showCollaborationPanel && (
          <PanelSlot>
            <CanonCollaborationPanel
              project={state.currentProject}
              document={currentDocument}
              comments={state.comments}
              presence={state.presence}
              isLoadingComments={state.isCommentsLoading}
              isLoadingPresence={state.isPresenceLoading}
              anchor={state.commentAnchor}
              anchorDocumentId={state.commentAnchorDocumentId}
              onCreateComment={actions.createComment}
              onAddReply={actions.addCommentReply}
              onToggleResolved={actions.toggleCommentResolved}
              onRefreshComments={actions.refreshComments}
              onClearAnchor={() => actions.setCommentAnchor(null)}
              onClose={actions.toggleCollaborationPanel}
            />
          </PanelSlot>
        )}
        {state.showAgentPanel && (
          <PanelSlot>
            <CanonAgentPanel
              agents={state.agents}
              runs={state.runs}
              activeRunId={state.activeRunId}
              onStartRun={actions.startRun}
              onCancelRun={actions.cancelRun}
              onApplyRunResult={actions.applyRunResult}
              onClose={actions.toggleAgentPanel}
            />
          </PanelSlot>
        )}
      </PanelDock>
    </Container>
  );
}
