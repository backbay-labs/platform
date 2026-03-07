import { useState, useEffect, useCallback } from "react";
import type { ClipInfo } from "../types";
import { fetchProjects, fetchClips } from "../api";

export interface UseProjectResult {
  projects: string[];
  selectedSlug: string | null;
  selectProject: (slug: string) => void;
  clips: ClipInfo[];
  refreshClips: () => void;
  loading: boolean;
}

export function useProject(): UseProjectResult {
  const [projects, setProjects] = useState<string[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [clips, setClips] = useState<ClipInfo[]>([]);
  const [loading, setLoading] = useState(true);

  // Fetch projects on mount
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchProjects()
      .then((list) => {
        if (!cancelled) setProjects(list);
      })
      .catch((err) => console.error("Failed to fetch projects:", err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch clips when slug changes
  useEffect(() => {
    if (!selectedSlug) {
      setClips([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    fetchClips(selectedSlug)
      .then((list) => {
        if (!cancelled) setClips(list);
      })
      .catch((err) => console.error("Failed to fetch clips:", err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSlug]);

  const selectProject = useCallback((slug: string) => {
    setSelectedSlug(slug);
  }, []);

  const refreshClips = useCallback(() => {
    if (!selectedSlug) return;
    setLoading(true);
    fetchClips(selectedSlug)
      .then(setClips)
      .catch((err) => console.error("Failed to refresh clips:", err))
      .finally(() => setLoading(false));
  }, [selectedSlug]);

  return { projects, selectedSlug, selectProject, clips, refreshClips, loading };
}
