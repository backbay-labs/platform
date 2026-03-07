import { useState, useRef, useCallback, useEffect } from "react";
import type { RenderJob } from "../types";
import { startRender as apiStartRender, subscribeRenderProgress } from "../api";

export interface UseRenderJobResult {
  jobId: string | null;
  progress: number;
  status: RenderJob["status"] | null;
  error: string | undefined;
  startRender: (slug: string, file: string, compositionType: string) => void;
  reset: () => void;
}

export function useRenderJob(): UseRenderJobResult {
  const [jobId, setJobId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<RenderJob["status"] | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);

  const unsubRef = useRef<(() => void) | null>(null);

  // Clean up SSE on unmount
  useEffect(() => {
    return () => {
      unsubRef.current?.();
    };
  }, []);

  const startRender = useCallback(
    async (slug: string, file: string, compositionType: string) => {
      // Clean up previous subscription
      unsubRef.current?.();
      unsubRef.current = null;

      setProgress(0);
      setStatus("rendering");
      setError(undefined);

      try {
        const id = await apiStartRender(slug, file, compositionType);
        setJobId(id);

        const unsub = subscribeRenderProgress(id, (data) => {
          setProgress(data.progress);
          setStatus(data.status);
          if (data.error) setError(data.error);

          // Auto-cleanup on terminal states
          if (data.status === "complete" || data.status === "error") {
            unsubRef.current?.();
            unsubRef.current = null;
          }
        });

        unsubRef.current = unsub;
      } catch (err) {
        setStatus("error");
        setError((err as Error).message);
      }
    },
    [],
  );

  const reset = useCallback(() => {
    unsubRef.current?.();
    unsubRef.current = null;
    setJobId(null);
    setProgress(0);
    setStatus(null);
    setError(undefined);
  }, []);

  return { jobId, progress, status, error, startRender, reset };
}
