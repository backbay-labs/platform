'use client';

import { useState, useEffect, useCallback } from 'react';
import type { Sigil } from '@/lib/sigil/types';

const GRIMOIRE_KEY = 'backbay:grimoire';

export interface GrimoireEntry {
  sigil: Sigil;
  activatedAt: Date;
  cubeSpawned: boolean;
  cubePosition?: { x: number; y: number };
}

export interface GrimoireStats {
  totalActivated: number;
  rarestTier: string;
  streakDays: number;
  lastActivation?: Date;
  discoveredTraits: string[];
}

export interface GrimoireState {
  entries: GrimoireEntry[];
  stats: GrimoireStats;
}

const defaultStats: GrimoireStats = {
  totalActivated: 0,
  rarestTier: 'common',
  streakDays: 0,
  discoveredTraits: [],
};

export interface UseGrimoireOptions {
  /** Callback when a storage error occurs */
  onError?: (error: string) => void;
}

export function useGrimoire(options?: UseGrimoireOptions) {
  const onError = options?.onError;
  const [state, setState] = useState<GrimoireState>({
    entries: [],
    stats: defaultStats,
  });

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(GRIMOIRE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        // Rehydrate dates
        const entries = parsed.entries.map((e: any) => ({
          ...e,
          activatedAt: new Date(e.activatedAt),
          sigil: {
            ...e.sigil,
            createdAt: new Date(e.sigil.createdAt),
          },
        }));
        setState({
          entries,
          stats: {
            ...parsed.stats,
            lastActivation: parsed.stats.lastActivation
              ? new Date(parsed.stats.lastActivation)
              : undefined,
          },
        });
      }
    } catch (e) {
      console.error('Failed to load grimoire:', e);
      onError?.('Failed to load your sigil collection');
    }
  }, [onError]);

  // Save to localStorage
  const save = useCallback((newState: GrimoireState) => {
    try {
      localStorage.setItem(GRIMOIRE_KEY, JSON.stringify(newState));
    } catch (e) {
      console.error('Failed to save grimoire:', e);
      // Check for quota exceeded
      if (e instanceof DOMException && (e.name === 'QuotaExceededError' || e.code === 22)) {
        onError?.('Storage full. Consider clearing old sigils.');
      } else {
        onError?.('Failed to save your sigil collection');
      }
    }
  }, [onError]);

  // Add a new sigil
  const addSigil = useCallback((sigil: Sigil) => {
    setState((prev) => {
      const entry: GrimoireEntry = {
        sigil,
        activatedAt: new Date(),
        cubeSpawned: true,
      };

      // Update stats
      const rarityOrder = ['common', 'uncommon', 'rare', 'legendary', 'mythic'];
      const currentRarityIndex = rarityOrder.indexOf(prev.stats.rarestTier);
      const newRarityIndex = rarityOrder.indexOf(sigil.rarity);

      // Collect discovered traits
      const newTraits = [...prev.stats.discoveredTraits];
      if (sigil.traits.symmetry !== 'none' && !newTraits.includes(sigil.traits.symmetry)) {
        newTraits.push(sigil.traits.symmetry);
      }
      if (sigil.traits.specialElement && !newTraits.includes(sigil.traits.specialElement)) {
        newTraits.push(sigil.traits.specialElement);
      }
      if (sigil.traits.hasInnerCircle && !newTraits.includes('innerCircle')) {
        newTraits.push('innerCircle');
      }
      if (sigil.traits.hasOuterRing && !newTraits.includes('outerRing')) {
        newTraits.push('outerRing');
      }
      if (sigil.traits.hasRunicMarks && !newTraits.includes('runicMarks')) {
        newTraits.push('runicMarks');
      }
      if (sigil.traits.hasConcentric && !newTraits.includes('concentric')) {
        newTraits.push('concentric');
      }

      // Calculate streak
      const lastDate = prev.stats.lastActivation;
      const today = new Date();
      let streakDays = prev.stats.streakDays;

      if (lastDate) {
        const dayDiff = Math.floor(
          (today.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24)
        );
        if (dayDiff === 1) {
          streakDays += 1;
        } else if (dayDiff > 1) {
          streakDays = 1;
        }
        // Same day doesn't change streak
      } else {
        streakDays = 1;
      }

      const newState: GrimoireState = {
        entries: [...prev.entries, entry],
        stats: {
          totalActivated: prev.stats.totalActivated + 1,
          rarestTier: newRarityIndex > currentRarityIndex ? sigil.rarity : prev.stats.rarestTier,
          streakDays,
          lastActivation: today,
          discoveredTraits: newTraits,
        },
      };

      save(newState);
      return newState;
    });
  }, [save]);

  // Get all activated sigils
  const getActivatedSigils = useCallback(() => {
    return state.entries.map(e => e.sigil);
  }, [state.entries]);

  // Get sigils that have spawned cubes
  const getSpawnedCubes = useCallback(() => {
    return state.entries.filter(e => e.cubeSpawned);
  }, [state.entries]);

  // Update cube position
  const updateCubePosition = useCallback((sigilId: string, position: { x: number; y: number }) => {
    setState((prev) => {
      const entries = prev.entries.map(e =>
        e.sigil.id === sigilId ? { ...e, cubePosition: position } : e
      );
      const newState = { ...prev, entries };
      save(newState);
      return newState;
    });
  }, [save]);

  // Remove cube (send to grimoire archive)
  const archiveCube = useCallback((sigilId: string) => {
    setState((prev) => {
      const entries = prev.entries.map(e =>
        e.sigil.id === sigilId ? { ...e, cubeSpawned: false } : e
      );
      const newState = { ...prev, entries };
      save(newState);
      return newState;
    });
  }, [save]);

  return {
    entries: state.entries,
    stats: state.stats,
    addSigil,
    getActivatedSigils,
    getSpawnedCubes,
    updateCubePosition,
    archiveCube,
  };
}
