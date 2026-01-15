/**
 * useArtifacts - Artifact loading and selection
 */
import { useState, useCallback } from "react";
import { getArtifacts as getArtifactsService } from "@/services";
import type { ArtifactInfo } from "@/types";

interface UseArtifactsReturn {
  artifacts: ArtifactInfo[];
  activeArtifact: ArtifactInfo | null;
  activeArtifactRelPath: string | null;
  isLoading: boolean;
  error: string | null;
  loadArtifacts: (projectRoot: string, runId: string) => Promise<ArtifactInfo[]>;
  selectArtifact: (relPath: string | null) => void;
  clearArtifacts: () => void;
}

export function useArtifacts(): UseArtifactsReturn {
  const [artifacts, setArtifacts] = useState<ArtifactInfo[]>([]);
  const [activeArtifactRelPath, setActiveArtifactRelPath] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeArtifact = artifacts.find((a) => a.relPath === activeArtifactRelPath) ?? null;

  const loadArtifacts = useCallback(
    async (projectRoot: string, runId: string): Promise<ArtifactInfo[]> => {
      setIsLoading(true);
      setError(null);

      try {
        const list = await getArtifactsService({ projectRoot, runId });
        setArtifacts(list);
        return list;
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        setError(message);
        return [];
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const selectArtifact = useCallback((relPath: string | null) => {
    setActiveArtifactRelPath(relPath);
  }, []);

  const clearArtifacts = useCallback(() => {
    setArtifacts([]);
    setActiveArtifactRelPath(null);
    setError(null);
  }, []);

  return {
    artifacts,
    activeArtifact,
    activeArtifactRelPath,
    isLoading,
    error,
    loadArtifacts,
    selectArtifact,
    clearArtifacts,
  };
}
