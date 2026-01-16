'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { generateSigil, regenerateSigil } from '@/lib/sigil';
import type { Sigil, SigilStyle, SigilPalette, SigilGenerationParams } from '@/lib/sigil/types';

export interface SigilGeneratorState {
  sigil: Sigil | null;
  isGenerating: boolean;
  showAnimation: boolean;
  intention: string;
  style: SigilStyle;
  complexity: number;
  palette: SigilPalette;
}

export interface SigilGeneratorActions {
  setIntention: (intention: string) => void;
  setStyle: (style: SigilStyle) => void;
  setComplexity: (complexity: number) => void;
  setPalette: (palette: SigilPalette) => void;
  generate: () => void;
  regenerate: () => void;
  clear: () => void;
  onAnimationComplete: () => void;
}

export function useSigilGenerator(): [SigilGeneratorState, SigilGeneratorActions] {
  // Input state
  const [intention, setIntention] = useState('');
  const [style, setStyle] = useState<SigilStyle>('gothic');
  const [complexity, setComplexity] = useState(5);
  const [palette, setPalette] = useState<SigilPalette>('gold');

  // Generation state
  const [sigil, setSigil] = useState<Sigil | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showAnimation, setShowAnimation] = useState(false);

  // Debounce timer for live regeneration
  const regenerateTimer = useRef<NodeJS.Timeout | null>(null);
  const lastParams = useRef<{ style: SigilStyle; complexity: number; palette: SigilPalette } | null>(null);

  // Generate new sigil from intention
  const generate = useCallback(() => {
    if (!intention.trim()) return;

    setIsGenerating(true);
    setShowAnimation(true);

    // Small delay for visual feedback
    setTimeout(() => {
      const newSigil = generateSigil({
        intention,
        style,
        complexity,
        palette,
      });

      setSigil(newSigil);
      setIsGenerating(false);
      lastParams.current = { style, complexity, palette };
    }, 100);
  }, [intention, style, complexity, palette]);

  // Regenerate with current params (when style/complexity changes)
  const regenerate = useCallback(() => {
    if (!sigil) return;

    setIsGenerating(true);
    setShowAnimation(true);

    setTimeout(() => {
      const newSigil = regenerateSigil(sigil, { style, complexity, palette });
      setSigil(newSigil);
      setIsGenerating(false);
      lastParams.current = { style, complexity, palette };
    }, 100);
  }, [sigil, style, complexity, palette]);

  // Auto-regenerate when params change (debounced)
  useEffect(() => {
    if (!sigil || !lastParams.current) return;

    const paramsChanged =
      lastParams.current.style !== style ||
      lastParams.current.complexity !== complexity ||
      lastParams.current.palette !== palette;

    if (!paramsChanged) return;

    if (regenerateTimer.current) {
      clearTimeout(regenerateTimer.current);
    }

    regenerateTimer.current = setTimeout(() => {
      regenerate();
    }, 150);

    return () => {
      if (regenerateTimer.current) {
        clearTimeout(regenerateTimer.current);
      }
    };
  }, [sigil, style, complexity, palette, regenerate]);

  // Clear sigil
  const clear = useCallback(() => {
    setSigil(null);
    setIntention('');
    setShowAnimation(false);
    lastParams.current = null;
  }, []);

  // Animation complete handler
  const onAnimationComplete = useCallback(() => {
    setShowAnimation(false);
  }, []);

  const state: SigilGeneratorState = {
    sigil,
    isGenerating,
    showAnimation,
    intention,
    style,
    complexity,
    palette,
  };

  const actions: SigilGeneratorActions = {
    setIntention,
    setStyle,
    setComplexity,
    setPalette,
    generate,
    regenerate,
    clear,
    onAnimationComplete,
  };

  return [state, actions];
}
