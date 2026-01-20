# Atlas Phase 4 Workstream B: CSV/JSON Export Functionality

**Date:** 2026-01-20
**Status:** Ready for Execution

---

## Objective

Implement data export functionality for panels (CSV and JSON formats).

---

## Tasks

### Task 1: Create Export Utilities

Create `/src/components/apps/Atlas/lib/export.ts`:

```typescript
'use client';

/**
 * Export utilities for Atlas panels
 *
 * Supports CSV and JSON export with metadata.
 */

export interface ExportMetadata {
  panelType: string;
  symbol?: string;
  timestamp: number;
  kernel?: string;
  pack?: string;
}

export interface ExportOptions {
  format: 'csv' | 'json';
  filename?: string;
  includeMetadata?: boolean;
}

/**
 * Convert data to CSV string
 */
export function toCSV(data: Record<string, unknown>[] | number[][], headers?: string[]): string {
  if (data.length === 0) return '';

  // Handle array of objects
  if (typeof data[0] === 'object' && !Array.isArray(data[0])) {
    const records = data as Record<string, unknown>[];
    const keys = headers || Object.keys(records[0]);
    const rows = [
      keys.join(','),
      ...records.map(row =>
        keys.map(key => {
          const value = row[key];
          if (value === null || value === undefined) return '';
          if (typeof value === 'string' && (value.includes(',') || value.includes('"'))) {
            return `"${value.replace(/"/g, '""')}"`;
          }
          return String(value);
        }).join(',')
      ),
    ];
    return rows.join('\n');
  }

  // Handle 2D array
  const matrix = data as number[][];
  const headerRow = headers ? headers.join(',') : '';
  const dataRows = matrix.map(row => row.join(','));
  return headerRow ? [headerRow, ...dataRows].join('\n') : dataRows.join('\n');
}

/**
 * Convert data to JSON string with optional metadata
 */
export function toJSON(
  data: unknown,
  metadata?: ExportMetadata,
  includeMetadata = true
): string {
  const exportData = includeMetadata && metadata
    ? { metadata, data }
    : data;

  return JSON.stringify(exportData, null, 2);
}

/**
 * Trigger file download in browser
 */
export function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Export data to file
 */
export function exportData(
  data: unknown,
  options: ExportOptions,
  metadata?: ExportMetadata
): void {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const baseFilename = options.filename || `atlas-export-${timestamp}`;

  if (options.format === 'csv') {
    // Data must be array for CSV
    if (!Array.isArray(data)) {
      console.error('CSV export requires array data');
      return;
    }
    const csv = toCSV(data as Record<string, unknown>[]);
    downloadFile(csv, `${baseFilename}.csv`, 'text/csv');
  } else {
    const json = toJSON(data, metadata, options.includeMetadata ?? true);
    downloadFile(json, `${baseFilename}.json`, 'application/json');
  }
}

/**
 * Export volatility surface data
 */
export function exportVolSurface(
  strikes: number[],
  expiries: number[],
  ivs: number[][],
  symbol: string
): void {
  // Flatten to records
  const records: Record<string, unknown>[] = [];
  for (let i = 0; i < strikes.length; i++) {
    for (let j = 0; j < expiries.length; j++) {
      records.push({
        strike: strikes[i],
        expiry: expiries[j],
        iv: ivs[i]?.[j] ?? null,
      });
    }
  }

  const metadata: ExportMetadata = {
    panelType: 'volatility-surface',
    symbol,
    timestamp: Date.now(),
  };

  exportData(records, { format: 'csv', filename: `vol-surface-${symbol}` }, metadata);
}

/**
 * Export Monte Carlo simulation results
 */
export function exportMonteCarlo(
  paths: number[][],
  stats: { mean: number; stdDev: number; p5: number; p95: number },
  symbol?: string
): void {
  const data = {
    summary: stats,
    pathCount: paths.length,
    stepsPerPath: paths[0]?.length ?? 0,
    finalPrices: paths.map(p => p[p.length - 1]),
  };

  const metadata: ExportMetadata = {
    panelType: 'monte-carlo',
    symbol,
    timestamp: Date.now(),
  };

  exportData(data, { format: 'json', filename: `monte-carlo-${symbol || 'export'}` }, metadata);
}

/**
 * Export Greeks calculation
 */
export function exportGreeks(
  greeks: { delta: number; gamma: number; theta: number; vega: number },
  inputs: { S: number; K: number; T: number; r: number; sigma: number },
  symbol?: string
): void {
  const data = { inputs, greeks };

  const metadata: ExportMetadata = {
    panelType: 'greeks',
    symbol,
    pack: 'greeks',
    timestamp: Date.now(),
  };

  exportData(data, { format: 'json', filename: `greeks-${symbol || 'export'}` }, metadata);
}

/**
 * Export scenario analysis
 */
export function exportScenario(
  before: Record<string, number>,
  after: Record<string, number>,
  params: Record<string, number>,
  symbol?: string
): void {
  const data = {
    parameters: params,
    before,
    after,
    changes: Object.keys(before).reduce((acc, key) => {
      acc[key] = after[key] - before[key];
      return acc;
    }, {} as Record<string, number>),
  };

  const metadata: ExportMetadata = {
    panelType: 'scenario',
    symbol,
    timestamp: Date.now(),
  };

  exportData(data, { format: 'json', filename: `scenario-${symbol || 'export'}` }, metadata);
}
```

### Task 2: Create useExport Hook

Create `/src/components/apps/Atlas/hooks/useExport.ts`:

```typescript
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
  exportToCSV: (data: Record<string, unknown>[], filename?: string) => void;
  exportToJSON: (data: unknown, metadata?: ExportMetadata, filename?: string) => void;
  exportVolSurface: typeof exportVolSurface;
  exportMonteCarlo: typeof exportMonteCarlo;
  exportGreeks: typeof exportGreeks;
  exportScenario: typeof exportScenario;
}

export function useExport(): UseExportResult {
  const [isExporting, setIsExporting] = useState(false);

  const exportToCSV = useCallback((data: Record<string, unknown>[], filename?: string) => {
    setIsExporting(true);
    try {
      exportData(data, { format: 'csv', filename });
    } finally {
      setIsExporting(false);
    }
  }, []);

  const exportToJSON = useCallback((data: unknown, metadata?: ExportMetadata, filename?: string) => {
    setIsExporting(true);
    try {
      exportData(data, { format: 'json', filename, includeMetadata: true }, metadata);
    } finally {
      setIsExporting(false);
    }
  }, []);

  return {
    isExporting,
    exportToCSV,
    exportToJSON,
    exportVolSurface,
    exportMonteCarlo,
    exportGreeks,
    exportScenario,
  };
}

export default useExport;
```

### Task 3: Create ExportButton Component

Create `/src/components/apps/Atlas/panels/ExportButton.tsx`:

```typescript
'use client';

/**
 * ExportButton - Dropdown button for export format selection
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import styled from 'styled-components';

interface ExportButtonProps {
  onExportCSV?: () => void;
  onExportJSON?: () => void;
  disabled?: boolean;
}

const Container = styled.div`
  position: relative;
  display: inline-block;
`;

const Button = styled.button<{ $disabled: boolean }>`
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  background: var(--bg-raised, #1a1a1a);
  border: 1px solid var(--border-subtle, #333);
  border-radius: 4px;
  color: var(--text-base, #ccc);
  font-family: var(--font-mono);
  font-size: 11px;
  cursor: ${({ $disabled }) => $disabled ? 'not-allowed' : 'pointer'};
  opacity: ${({ $disabled }) => $disabled ? 0.5 : 1};
  transition: all 0.2s;

  &:hover:not(:disabled) {
    border-color: var(--gold, #d4a84b);
    color: var(--gold, #d4a84b);
  }
`;

const Dropdown = styled.div<{ $visible: boolean }>`
  position: absolute;
  top: 100%;
  right: 0;
  margin-top: 4px;
  background: var(--bg-raised, #1a1a1a);
  border: 1px solid var(--border-subtle, #333);
  border-radius: 4px;
  overflow: hidden;
  opacity: ${({ $visible }) => $visible ? 1 : 0};
  visibility: ${({ $visible }) => $visible ? 'visible' : 'hidden'};
  transform: translateY(${({ $visible }) => $visible ? '0' : '-4px'});
  transition: all 0.15s;
  z-index: 100;
`;

const DropdownItem = styled.button`
  display: block;
  width: 100%;
  padding: 8px 16px;
  background: transparent;
  border: none;
  color: var(--text-base, #ccc);
  font-family: var(--font-mono);
  font-size: 11px;
  text-align: left;
  cursor: pointer;
  transition: background 0.15s;

  &:hover {
    background: var(--bg-surface, #141414);
    color: var(--gold, #d4a84b);
  }
`;

export function ExportButton({ onExportCSV, onExportJSON, disabled = false }: ExportButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleClickOutside = useCallback((e: MouseEvent) => {
    if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
      setIsOpen(false);
    }
  }, []);

  useEffect(() => {
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [handleClickOutside]);

  const handleCSV = useCallback(() => {
    onExportCSV?.();
    setIsOpen(false);
  }, [onExportCSV]);

  const handleJSON = useCallback(() => {
    onExportJSON?.();
    setIsOpen(false);
  }, [onExportJSON]);

  return (
    <Container ref={containerRef}>
      <Button
        $disabled={disabled}
        disabled={disabled}
        onClick={() => setIsOpen(prev => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
      >
        Export ▾
      </Button>
      <Dropdown $visible={isOpen} role="menu">
        {onExportCSV && (
          <DropdownItem onClick={handleCSV} role="menuitem">
            Export as CSV
          </DropdownItem>
        )}
        {onExportJSON && (
          <DropdownItem onClick={handleJSON} role="menuitem">
            Export as JSON
          </DropdownItem>
        )}
      </Dropdown>
    </Container>
  );
}

export default ExportButton;
```

### Task 4: Update Exports

Update `/src/components/apps/Atlas/lib/index.ts` (create if doesn't exist):

```typescript
export * from './export';
export * from './queryClassifier';
export * from './modeHandlers';
```

Update `/src/components/apps/Atlas/hooks/index.ts` to include useExport.

Update `/src/components/apps/Atlas/panels/index.ts` to include ExportButton.

### Task 5: Verify TypeScript Compilation

```bash
cd /Users/connor/Medica/glia-fab/apps/backbay/client/web
bunx tsc --noEmit --skipLibCheck 2>&1 | grep -E "(export|Export)" | head -20
```

---

## Definition of Done

- [ ] toCSV converts array data to valid CSV format
- [ ] toJSON includes metadata when requested
- [ ] downloadFile triggers browser download
- [ ] Export functions exist for vol surface, Monte Carlo, Greeks, scenario
- [ ] ExportButton provides dropdown with format selection
- [ ] useExport hook provides convenient export methods
- [ ] TypeScript compiles without errors
