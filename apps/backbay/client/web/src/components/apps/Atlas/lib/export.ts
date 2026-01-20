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
      throw new Error('CSV export requires array data');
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
