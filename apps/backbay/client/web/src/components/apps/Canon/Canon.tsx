'use client';

// Canon: The Creative Writing Hub
// v2: Seed-based skeleton canvas with intensity-driven UI
// Integrated with useCanonProject for hybrid local+API persistence

import { useState, useCallback, useEffect } from 'react';
import styled from 'styled-components';
import { SkeletonCanvas } from './v2/SkeletonCanvas';
import { SyncIndicator } from './SyncIndicator';
import { useCanonProject } from './useCanonProject';
import type { Seed } from './v2/types';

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
      />
    </Container>
  );
}
