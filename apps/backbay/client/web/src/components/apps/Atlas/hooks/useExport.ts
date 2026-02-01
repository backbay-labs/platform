'use client';

/**
 * useExport - Hook for panel data export
 */

import { useCallback, useState } from 'react';
import {
  exportData,
  exportVolSurface,
  exportMonteCarlo,
  exportGreeks,
  exportScenario,
  type ExportOptions,
  type ExportMetadata,
} from '../lib/export';

interface UseExportResult {
  isExporting: boolean;
  lastError: Error | null;
  clearError: () => void;
  exportToCSV: (data: Record<string, unknown>[], filename?: string) => void;
  exportToJSON: (data: unknown, metadata?: ExportMetadata, filename?: string) => void;
  exportVolSurface: typeof exportVolSurface;
  exportMonteCarlo: typeof exportMonteCarlo;
  exportGreeks: typeof exportGreeks;
  exportScenario: typeof exportScenario;
}

export function useExport(): UseExportResult {
  const [isExporting, setIsExporting] = useState(false);
  const [lastError, setLastError] = useState<Error | null>(null);

  const clearError = useCallback(() => {
    setLastError(null);
  }, []);

  const exportToCSV = useCallback((data: Record<string, unknown>[], filename?: string) => {
    setIsExporting(true);
    setLastError(null);
    try {
      exportData(data, { format: 'csv', filename });
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      setLastError(err);
    } finally {
      setIsExporting(false);
    }
  }, []);

  const exportToJSON = useCallback((data: unknown, metadata?: ExportMetadata, filename?: string) => {
    setIsExporting(true);
    setLastError(null);
    try {
      exportData(data, { format: 'json', filename, includeMetadata: true }, metadata);
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      setLastError(err);
    } finally {
      setIsExporting(false);
    }
  }, []);

  return {
    isExporting,
    lastError,
    clearError,
    exportToCSV,
    exportToJSON,
    exportVolSurface,
    exportMonteCarlo,
    exportGreeks,
    exportScenario,
  };
}

export default useExport;
