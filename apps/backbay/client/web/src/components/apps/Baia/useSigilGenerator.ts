'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { generateSigil, regenerateSigil } from '@/lib/sigil';
import type { Sigil, SigilStyle, SigilPalette, SigilGenerationParams } from '@/lib/sigil/types';
import type { UserSketchGeometry } from '@/lib/sigil/drawing/types';
import type { ProcessedFile, FileAnalysis } from '@/lib/sigil/upload/types';

export type BaiaMode = 'generate' | 'draw' | 'hybrid' | 'upload';
export type HybridMode = 'pure' | 'enhance' | 'blend';

export interface SigilGeneratorState {
  sigil: Sigil | null;
  isGenerating: boolean;
  showAnimation: boolean;
  intention: string;
  style: SigilStyle;
  complexity: number;
  palette: SigilPalette;
  mode: BaiaMode;
  hybridMode: HybridMode;
  userSketch: UserSketchGeometry | null;
  activeFile: ProcessedFile | null;
}

export interface SigilGeneratorActions {
  setIntention: (intention: string) => void;
  setStyle: (style: SigilStyle) => void;
  setComplexity: (complexity: number) => void;
  setPalette: (palette: SigilPalette) => void;
  setMode: (mode: BaiaMode) => void;
  setHybridMode: (mode: HybridMode) => void;
  setUserSketch: (sketch: UserSketchGeometry | null) => void;
  setActiveFile: (file: ProcessedFile | null) => void;
  generate: () => void;
  generateFromSketch: (sketch: UserSketchGeometry) => void;
  generateFromFile: (file: ProcessedFile) => void;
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

  // Mode state
  const [mode, setMode] = useState<BaiaMode>('generate');
  const [hybridMode, setHybridMode] = useState<HybridMode>('enhance');
  const [userSketch, setUserSketch] = useState<UserSketchGeometry | null>(null);
  const [activeFile, setActiveFile] = useState<ProcessedFile | null>(null);

  // Generation state
  const [sigil, setSigil] = useState<Sigil | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showAnimation, setShowAnimation] = useState(false);

  // Debounce timer for live regeneration
  const regenerateTimer = useRef<NodeJS.Timeout | null>(null);
  const lastParams = useRef<{ style: SigilStyle; complexity: number; palette: SigilPalette } | null>(null);

  // Generate new sigil from intention (pure algorithmic)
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
        userSketch: userSketch ?? undefined,
        hybridMode: mode === 'hybrid' ? hybridMode : 'pure',
      });

      setSigil(newSigil);
      setIsGenerating(false);
      lastParams.current = { style, complexity, palette };
    }, 100);
  }, [intention, style, complexity, palette, userSketch, mode, hybridMode]);

  // Generate from user sketch (hybrid mode)
  const generateFromSketch = useCallback((sketch: UserSketchGeometry) => {
    setUserSketch(sketch);
    setIsGenerating(true);
    setShowAnimation(true);

    // Use suggested style if no intention set
    const useStyle = sketch.suggestedStyle || style;

    // Build intention from suggestions if empty
    let useIntention = intention.trim();
    if (!useIntention && sketch.suggestedIntentions.length > 0) {
      useIntention = sketch.suggestedIntentions
        .slice(0, 2)
        .map(s => s.theme)
        .join(' and ');
    }

    setTimeout(() => {
      const newSigil = generateSigil({
        intention: useIntention || 'intuitive creation',
        style: useStyle,
        complexity: sketch.suggestedIntentions.length > 3 ? Math.min(10, complexity + 2) : complexity,
        palette,
        userSketch: sketch,
        hybridMode: hybridMode,
      });

      setSigil(newSigil);
      setIsGenerating(false);
      setMode('hybrid'); // Switch to hybrid view
      lastParams.current = { style: useStyle, complexity, palette };
    }, 150);
  }, [intention, style, complexity, palette, hybridMode]);

  // Generate from uploaded file analysis
  const generateFromFile = useCallback((file: ProcessedFile) => {
    if (!file.analysis) return;

    setActiveFile(file);
    setIsGenerating(true);
    setShowAnimation(true);

    // Extract suggestions from file analysis
    const analysis = file.analysis;
    let useStyle: SigilStyle = style;
    let useIntention = intention.trim();
    let usePalette: SigilPalette = palette;

    // Apply analysis-specific suggestions
    switch (analysis.type) {
      case 'image':
        useStyle = analysis.data.suggestedStyle;
        usePalette = analysis.data.suggestedPalette;
        if (!useIntention && analysis.data.suggestedIntentions.length > 0) {
          useIntention = analysis.data.suggestedIntentions.slice(0, 2).join(' and ');
        }
        break;

      case 'video':
        useStyle = analysis.data.suggestedStyle;
        if (!useIntention && analysis.data.suggestedIntentions.length > 0) {
          useIntention = analysis.data.suggestedIntentions.slice(0, 2).join(' and ');
        }
        break;

      case 'text':
        useStyle = analysis.data.suggestedStyle;
        if (!useIntention && analysis.data.suggestedIntentions.length > 0) {
          useIntention = analysis.data.suggestedIntentions.slice(0, 2).join(' and ');
        }
        break;

      case 'pdf':
        if (!useIntention && analysis.data.suggestedIntentions.length > 0) {
          useIntention = analysis.data.suggestedIntentions.slice(0, 2).join(' and ');
        }
        break;
    }

    // Update state with suggestions
    if (useStyle !== style) setStyle(useStyle);
    if (usePalette !== palette) setPalette(usePalette);
    if (useIntention && useIntention !== intention) setIntention(useIntention);

    setTimeout(() => {
      const newSigil = generateSigil({
        intention: useIntention || file.file.name.replace(/\.[^/.]+$/, ''),
        style: useStyle,
        complexity,
        palette: usePalette,
        hybridMode: 'pure',
      });

      setSigil(newSigil);
      setIsGenerating(false);
      setMode('upload');
      lastParams.current = { style: useStyle, complexity, palette: usePalette };
    }, 150);
  }, [intention, style, complexity, palette]);

  // Regenerate with current params (when style/complexity changes)
  const regenerate = useCallback(() => {
    if (!sigil) return;

    setIsGenerating(true);
    setShowAnimation(true);

    setTimeout(() => {
      const newSigil = generateSigil({
        intention: sigil.intention,
        style,
        complexity,
        palette,
        seed: sigil.seed,
        userSketch: userSketch ?? undefined,
        hybridMode: mode === 'hybrid' || userSketch ? hybridMode : 'pure',
      });
      setSigil(newSigil);
      setIsGenerating(false);
      lastParams.current = { style, complexity, palette };
    }, 100);
  }, [sigil, style, complexity, palette, userSketch, mode, hybridMode]);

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
    setUserSketch(null);
    setActiveFile(null);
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
    mode,
    hybridMode,
    userSketch,
    activeFile,
  };

  const actions: SigilGeneratorActions = {
    setIntention,
    setStyle,
    setComplexity,
    setPalette,
    setMode,
    setHybridMode,
    setUserSketch,
    setActiveFile,
    generate,
    generateFromSketch,
    generateFromFile,
    regenerate,
    clear,
    onAnimationComplete,
  };

  return [state, actions];
}
