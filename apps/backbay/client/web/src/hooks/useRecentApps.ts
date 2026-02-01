'use client';

import { useState, useEffect, useCallback } from 'react';
import type { AppIconName } from '@/types/iconography';

const STORAGE_KEY = 'backbay-recent-apps';
const MAX_RECENT = 5;

export interface RecentApp {
  id: string;
  processId: string;
  label: string;
  icon: AppIconName;
  documentId?: string;
  timestamp: number;
}

export function useRecentApps() {
  const [recentApps, setRecentApps] = useState<RecentApp[]>([]);

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        setRecentApps(JSON.parse(stored));
      }
    } catch (e) {
      console.warn('Failed to load recent apps:', e);
    }
  }, []);

  // Save to localStorage when recentApps changes
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(recentApps));
    } catch (e) {
      console.warn('Failed to save recent apps:', e);
    }
  }, [recentApps]);

  const addRecentApp = useCallback((app: Omit<RecentApp, 'timestamp'>) => {
    setRecentApps((prev) => {
      // Remove existing entry for this app
      const filtered = prev.filter(
        (a) => !(a.id === app.id && a.documentId === app.documentId)
      );

      // Add new entry at the beginning
      const newEntry: RecentApp = {
        ...app,
        timestamp: Date.now(),
      };

      // Keep only MAX_RECENT items
      return [newEntry, ...filtered].slice(0, MAX_RECENT);
    });
  }, []);

  const clearRecentApps = useCallback(() => {
    setRecentApps([]);
  }, []);

  return { recentApps, addRecentApp, clearRecentApps };
}
