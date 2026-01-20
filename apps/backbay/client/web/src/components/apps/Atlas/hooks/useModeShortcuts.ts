import { useEffect } from 'react';
import { useSetMode, type AtlasMode } from '@/state/atlasModeStore';

export function useModeShortcuts(enabled: boolean = true) {
  const setMode = useSetMode();

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Only handle Cmd/Ctrl + number
      if (!e.metaKey && !e.ctrlKey) return;

      const modeMap: Record<string, AtlasMode> = {
        '1': 'canvas',
        '2': 'execute',
        '3': 'watchlist',
        '4': 'settings',
      };

      const mode = modeMap[e.key];
      if (mode) {
        e.preventDefault();
        setMode(mode);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, setMode]);
}
