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

export function Canon({ id }: CanonProps) {
  const [state, actions] = useCanonProject();
  const [seed, setSeed] = useState<Seed | null>(null);

  // Get current document content from project state
  const currentDocumentId = state.selectedDocumentId;
  const currentDocument = state.currentDocument;
  const initialContent = currentDocument?.content ?? '';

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

      <SkeletonCanvas
        seed={seed}
        onSeedPlant={handleSeedPlant}
        onContentChange={handleContentChange}
        initialContent={initialContent}
      />
    </Container>
  );
}
