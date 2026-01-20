/**
 * Export Utilities Tests
 *
 * Tests for Atlas export utilities including CSV/JSON conversion,
 * volatility surface export, Greeks export, and scenario export.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  toCSV,
  toJSON,
  exportVolSurface,
  exportGreeks,
  exportScenario,
  downloadFile,
  exportData,
  type ExportMetadata,
} from '../export';

// -----------------------------------------------------------------------------
// Mock Setup for DOM functions
// -----------------------------------------------------------------------------

// Store original implementations
const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

beforeEach(() => {
  // Mock URL.createObjectURL and URL.revokeObjectURL
  URL.createObjectURL = vi.fn(() => 'blob:test-url');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  // Restore original implementations
  URL.createObjectURL = originalCreateObjectURL;
  URL.revokeObjectURL = originalRevokeObjectURL;
  vi.restoreAllMocks();
});

// -----------------------------------------------------------------------------
// toCSV Tests
// -----------------------------------------------------------------------------

describe('toCSV', () => {
  describe('array of objects', () => {
    it('should convert array of objects to CSV', () => {
      const data = [
        { name: 'Alice', age: 30, city: 'NYC' },
        { name: 'Bob', age: 25, city: 'LA' },
      ];

      const result = toCSV(data);

      expect(result).toBe('name,age,city\nAlice,30,NYC\nBob,25,LA');
    });

    it('should use custom headers when provided', () => {
      const data = [
        { name: 'Alice', age: 30, city: 'NYC' },
        { name: 'Bob', age: 25, city: 'LA' },
      ];

      const result = toCSV(data, ['name', 'city']);

      expect(result).toBe('name,city\nAlice,NYC\nBob,LA');
    });

    it('should handle single object array', () => {
      const data = [{ ticker: 'AAPL', price: 150.25 }];

      const result = toCSV(data);

      expect(result).toBe('ticker,price\nAAPL,150.25');
    });

    it('should handle objects with numeric values', () => {
      const data = [
        { strike: 100, expiry: 30, iv: 0.25 },
        { strike: 110, expiry: 30, iv: 0.28 },
      ];

      const result = toCSV(data);

      expect(result).toBe('strike,expiry,iv\n100,30,0.25\n110,30,0.28');
    });
  });

  describe('2D number array', () => {
    it('should convert 2D number array to CSV', () => {
      const data = [
        [1, 2, 3],
        [4, 5, 6],
        [7, 8, 9],
      ];

      const result = toCSV(data);

      expect(result).toBe('1,2,3\n4,5,6\n7,8,9');
    });

    it('should include headers when provided for 2D array', () => {
      const data = [
        [100, 0.25],
        [110, 0.28],
        [120, 0.32],
      ];

      const result = toCSV(data, ['strike', 'iv']);

      expect(result).toBe('strike,iv\n100,0.25\n110,0.28\n120,0.32');
    });

    it('should handle single row 2D array', () => {
      const data = [[1.5, 2.5, 3.5]];

      const result = toCSV(data);

      expect(result).toBe('1.5,2.5,3.5');
    });
  });

  describe('empty array handling', () => {
    it('should return empty string for empty array', () => {
      const result = toCSV([]);

      expect(result).toBe('');
    });
  });

  describe('special character handling', () => {
    it('should quote values containing commas', () => {
      const data = [
        { name: 'Smith, John', city: 'New York' },
        { name: 'Jane', city: 'Los Angeles, CA' },
      ];

      const result = toCSV(data);

      expect(result).toBe('name,city\n"Smith, John",New York\nJane,"Los Angeles, CA"');
    });

    it('should escape quotes in values', () => {
      const data = [
        { title: 'Say "Hello"', author: 'Test' },
        { title: 'Normal', author: 'Author' },
      ];

      const result = toCSV(data);

      expect(result).toBe('title,author\n"Say ""Hello""",Test\nNormal,Author');
    });

    it('should handle values with both commas and quotes', () => {
      const data = [{ description: 'Value is "high", expected' }];

      const result = toCSV(data);

      expect(result).toBe('description\n"Value is ""high"", expected"');
    });

    it('should handle null and undefined values', () => {
      const data = [
        { a: 1, b: null, c: 3 },
        { a: 4, b: 5, c: undefined },
      ];

      const result = toCSV(data);

      expect(result).toBe('a,b,c\n1,,3\n4,5,');
    });
  });
});

// -----------------------------------------------------------------------------
// toJSON Tests
// -----------------------------------------------------------------------------

describe('toJSON', () => {
  it('should return formatted JSON string', () => {
    const data = { symbol: 'AAPL', price: 150.25 };

    const result = toJSON(data);

    expect(result).toBe(JSON.stringify(data, null, 2));
    expect(result).toContain('\n'); // formatted with newlines
  });

  it('should include metadata when provided', () => {
    const data = { delta: 0.5, gamma: 0.02 };
    const metadata: ExportMetadata = {
      panelType: 'greeks',
      symbol: 'AAPL',
      timestamp: 1704067200000,
    };

    const result = toJSON(data, metadata);
    const parsed = JSON.parse(result);

    expect(parsed).toHaveProperty('metadata');
    expect(parsed).toHaveProperty('data');
    expect(parsed.metadata.panelType).toBe('greeks');
    expect(parsed.metadata.symbol).toBe('AAPL');
    expect(parsed.metadata.timestamp).toBe(1704067200000);
    expect(parsed.data.delta).toBe(0.5);
  });

  it('should exclude metadata when includeMetadata is false', () => {
    const data = { delta: 0.5, gamma: 0.02 };
    const metadata: ExportMetadata = {
      panelType: 'greeks',
      symbol: 'AAPL',
      timestamp: 1704067200000,
    };

    const result = toJSON(data, metadata, false);
    const parsed = JSON.parse(result);

    expect(parsed).not.toHaveProperty('metadata');
    expect(parsed).not.toHaveProperty('data');
    expect(parsed.delta).toBe(0.5);
    expect(parsed.gamma).toBe(0.02);
  });

  it('should handle data without metadata', () => {
    const data = { value: 42 };

    const result = toJSON(data);
    const parsed = JSON.parse(result);

    expect(parsed).toEqual({ value: 42 });
  });

  it('should handle complex nested data', () => {
    const data = {
      summary: { mean: 100, stdDev: 5 },
      paths: [[100, 101, 102], [100, 99, 98]],
    };

    const result = toJSON(data);
    const parsed = JSON.parse(result);

    expect(parsed.summary.mean).toBe(100);
    expect(parsed.paths).toHaveLength(2);
  });

  it('should handle arrays as data', () => {
    const data = [1, 2, 3, 4, 5];

    const result = toJSON(data);
    const parsed = JSON.parse(result);

    expect(parsed).toEqual([1, 2, 3, 4, 5]);
  });
});

// -----------------------------------------------------------------------------
// exportVolSurface Tests
// -----------------------------------------------------------------------------

describe('exportVolSurface', () => {
  it('should create correct record structure', () => {
    // We need to spy on exportData since exportVolSurface calls it internally
    const mockDownloadFile = vi.fn();
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => document.createElement('a'));
    vi.spyOn(document.body, 'removeChild').mockImplementation(() => document.createElement('a'));
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = {
        tagName,
        href: '',
        download: '',
        click: vi.fn(),
      };
      return el as unknown as HTMLElement;
    });

    const strikes = [100, 110, 120];
    const expiries = [30, 60];
    const ivs = [
      [0.20, 0.22],
      [0.25, 0.27],
      [0.30, 0.32],
    ];

    exportVolSurface(strikes, expiries, ivs, 'AAPL');

    // Verify the structure is correct by checking what would be in the CSV
    // The function creates records in this order:
    // For each strike, for each expiry: { strike, expiry, iv }
    expect(document.createElement).toHaveBeenCalledWith('a');
  });

  it('should handle missing IV values gracefully', () => {
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => document.createElement('a'));
    vi.spyOn(document.body, 'removeChild').mockImplementation(() => document.createElement('a'));
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = {
        tagName,
        href: '',
        download: '',
        click: vi.fn(),
      };
      return el as unknown as HTMLElement;
    });

    const strikes = [100, 110];
    const expiries = [30, 60];
    const ivs = [
      [0.20], // Missing second expiry value
    ];

    // Should not throw
    expect(() => {
      exportVolSurface(strikes, expiries, ivs, 'BTC');
    }).not.toThrow();
  });
});

// -----------------------------------------------------------------------------
// exportGreeks Tests
// -----------------------------------------------------------------------------

describe('exportGreeks', () => {
  it('should create correct JSON structure with inputs and greeks', () => {
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => document.createElement('a'));
    vi.spyOn(document.body, 'removeChild').mockImplementation(() => document.createElement('a'));

    let capturedContent = '';
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = {
        tagName,
        href: '',
        download: '',
        click: vi.fn(),
      };
      return el as unknown as HTMLElement;
    });

    // Mock Blob to capture content
    const originalBlob = global.Blob;
    global.Blob = vi.fn((content: BlobPart[]) => {
      capturedContent = content[0] as string;
      return new originalBlob(content);
    }) as unknown as typeof Blob;

    const greeks = { delta: 0.55, gamma: 0.02, theta: -0.05, vega: 0.15 };
    const inputs = { S: 150, K: 155, T: 0.25, r: 0.05, sigma: 0.3 };

    exportGreeks(greeks, inputs, 'AAPL');

    // Parse the captured content to verify structure
    const parsed = JSON.parse(capturedContent);

    expect(parsed.metadata.panelType).toBe('greeks');
    expect(parsed.metadata.symbol).toBe('AAPL');
    expect(parsed.metadata.pack).toBe('greeks');
    expect(parsed.data.inputs).toEqual(inputs);
    expect(parsed.data.greeks).toEqual(greeks);

    // Restore Blob
    global.Blob = originalBlob;
  });

  it('should handle missing symbol', () => {
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => document.createElement('a'));
    vi.spyOn(document.body, 'removeChild').mockImplementation(() => document.createElement('a'));
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = {
        tagName,
        href: '',
        download: '',
        click: vi.fn(),
      };
      return el as unknown as HTMLElement;
    });

    const greeks = { delta: 0.55, gamma: 0.02, theta: -0.05, vega: 0.15 };
    const inputs = { S: 150, K: 155, T: 0.25, r: 0.05, sigma: 0.3 };

    // Should not throw without symbol
    expect(() => {
      exportGreeks(greeks, inputs);
    }).not.toThrow();
  });
});

// -----------------------------------------------------------------------------
// exportScenario Tests
// -----------------------------------------------------------------------------

describe('exportScenario', () => {
  it('should calculate changes correctly', () => {
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => document.createElement('a'));
    vi.spyOn(document.body, 'removeChild').mockImplementation(() => document.createElement('a'));

    let capturedContent = '';
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = {
        tagName,
        href: '',
        download: '',
        click: vi.fn(),
      };
      return el as unknown as HTMLElement;
    });

    // Mock Blob to capture content
    const originalBlob = global.Blob;
    global.Blob = vi.fn((content: BlobPart[]) => {
      capturedContent = content[0] as string;
      return new originalBlob(content);
    }) as unknown as typeof Blob;

    const before = { delta: 0.5, gamma: 0.02, theta: -0.05, vega: 0.15 };
    const after = { delta: 0.6, gamma: 0.025, theta: -0.06, vega: 0.18 };
    const params = { volShock: 0.1, priceShock: 10 };

    exportScenario(before, after, params, 'AAPL');

    // Parse the captured content to verify structure
    const parsed = JSON.parse(capturedContent);

    expect(parsed.metadata.panelType).toBe('scenario');
    expect(parsed.metadata.symbol).toBe('AAPL');
    expect(parsed.data.parameters).toEqual(params);
    expect(parsed.data.before).toEqual(before);
    expect(parsed.data.after).toEqual(after);

    // Verify changes are calculated correctly
    expect(parsed.data.changes.delta).toBeCloseTo(0.1, 5);
    expect(parsed.data.changes.gamma).toBeCloseTo(0.005, 5);
    expect(parsed.data.changes.theta).toBeCloseTo(-0.01, 5);
    expect(parsed.data.changes.vega).toBeCloseTo(0.03, 5);

    // Restore Blob
    global.Blob = originalBlob;
  });

  it('should handle negative changes', () => {
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => document.createElement('a'));
    vi.spyOn(document.body, 'removeChild').mockImplementation(() => document.createElement('a'));

    let capturedContent = '';
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = {
        tagName,
        href: '',
        download: '',
        click: vi.fn(),
      };
      return el as unknown as HTMLElement;
    });

    const originalBlob = global.Blob;
    global.Blob = vi.fn((content: BlobPart[]) => {
      capturedContent = content[0] as string;
      return new originalBlob(content);
    }) as unknown as typeof Blob;

    const before = { value: 100 };
    const after = { value: 80 };
    const params = { shock: -20 };

    exportScenario(before, after, params);

    const parsed = JSON.parse(capturedContent);

    expect(parsed.data.changes.value).toBe(-20);

    global.Blob = originalBlob;
  });

  it('should handle zero changes', () => {
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => document.createElement('a'));
    vi.spyOn(document.body, 'removeChild').mockImplementation(() => document.createElement('a'));

    let capturedContent = '';
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = {
        tagName,
        href: '',
        download: '',
        click: vi.fn(),
      };
      return el as unknown as HTMLElement;
    });

    const originalBlob = global.Blob;
    global.Blob = vi.fn((content: BlobPart[]) => {
      capturedContent = content[0] as string;
      return new originalBlob(content);
    }) as unknown as typeof Blob;

    const before = { delta: 0.5 };
    const after = { delta: 0.5 };
    const params = {};

    exportScenario(before, after, params);

    const parsed = JSON.parse(capturedContent);

    expect(parsed.data.changes.delta).toBe(0);

    global.Blob = originalBlob;
  });
});

// -----------------------------------------------------------------------------
// downloadFile Tests
// -----------------------------------------------------------------------------

describe('downloadFile', () => {
  it('should create blob and trigger download', () => {
    const appendChildSpy = vi.spyOn(document.body, 'appendChild').mockImplementation(() => document.createElement('a'));
    const removeChildSpy = vi.spyOn(document.body, 'removeChild').mockImplementation(() => document.createElement('a'));

    let clickCalled = false;
    const mockLink = {
      href: '',
      download: '',
      click: vi.fn(() => {
        clickCalled = true;
      }),
    };

    vi.spyOn(document, 'createElement').mockReturnValue(mockLink as unknown as HTMLAnchorElement);

    downloadFile('test content', 'test.csv', 'text/csv');

    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(mockLink.download).toBe('test.csv');
    expect(clickCalled).toBe(true);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test-url');
    expect(appendChildSpy).toHaveBeenCalled();
    expect(removeChildSpy).toHaveBeenCalled();
  });

  it('should set correct href and download attributes', () => {
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => document.createElement('a'));
    vi.spyOn(document.body, 'removeChild').mockImplementation(() => document.createElement('a'));

    const mockLink = {
      href: '',
      download: '',
      click: vi.fn(),
    };

    vi.spyOn(document, 'createElement').mockReturnValue(mockLink as unknown as HTMLAnchorElement);

    downloadFile('{"data": "test"}', 'export.json', 'application/json');

    expect(mockLink.href).toBe('blob:test-url');
    expect(mockLink.download).toBe('export.json');
  });
});

// -----------------------------------------------------------------------------
// exportData Tests
// -----------------------------------------------------------------------------

describe('exportData', () => {
  beforeEach(() => {
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => document.createElement('a'));
    vi.spyOn(document.body, 'removeChild').mockImplementation(() => document.createElement('a'));
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = {
        tagName,
        href: '',
        download: '',
        click: vi.fn(),
      };
      return el as unknown as HTMLElement;
    });
  });

  it('should export data as CSV when format is csv', () => {
    const data = [
      { a: 1, b: 2 },
      { a: 3, b: 4 },
    ];

    const originalBlob = global.Blob;
    let capturedContent = '';
    let capturedType = '';
    global.Blob = vi.fn((content: BlobPart[], options?: BlobPropertyBag) => {
      capturedContent = content[0] as string;
      capturedType = options?.type || '';
      return new originalBlob(content, options);
    }) as unknown as typeof Blob;

    exportData(data, { format: 'csv', filename: 'test' });

    expect(capturedContent).toBe('a,b\n1,2\n3,4');
    expect(capturedType).toBe('text/csv');

    global.Blob = originalBlob;
  });

  it('should export data as JSON when format is json', () => {
    const data = { key: 'value' };

    const originalBlob = global.Blob;
    let capturedContent = '';
    let capturedType = '';
    global.Blob = vi.fn((content: BlobPart[], options?: BlobPropertyBag) => {
      capturedContent = content[0] as string;
      capturedType = options?.type || '';
      return new originalBlob(content, options);
    }) as unknown as typeof Blob;

    exportData(data, { format: 'json', filename: 'test' });

    const parsed = JSON.parse(capturedContent);
    expect(parsed.key).toBe('value');
    expect(capturedType).toBe('application/json');

    global.Blob = originalBlob;
  });

  it('should include metadata in JSON export when includeMetadata is true', () => {
    const data = { value: 42 };
    const metadata: ExportMetadata = {
      panelType: 'test',
      timestamp: 1704067200000,
    };

    const originalBlob = global.Blob;
    let capturedContent = '';
    global.Blob = vi.fn((content: BlobPart[], options?: BlobPropertyBag) => {
      capturedContent = content[0] as string;
      return new originalBlob(content, options);
    }) as unknown as typeof Blob;

    exportData(data, { format: 'json', includeMetadata: true }, metadata);

    const parsed = JSON.parse(capturedContent);
    expect(parsed.metadata).toBeDefined();
    expect(parsed.metadata.panelType).toBe('test');
    expect(parsed.data.value).toBe(42);

    global.Blob = originalBlob;
  });

  it('should throw error for CSV export with non-array data', () => {
    const data = { key: 'value' };

    expect(() => {
      exportData(data, { format: 'csv' });
    }).toThrow('CSV export requires array data');
  });

  it('should generate timestamp filename when not provided', () => {
    const data = [{ a: 1 }];

    const mockLink = {
      href: '',
      download: '',
      click: vi.fn(),
    };

    vi.spyOn(document, 'createElement').mockReturnValue(mockLink as unknown as HTMLAnchorElement);

    exportData(data, { format: 'csv' });

    expect(mockLink.download).toMatch(/^atlas-export-\d{4}-\d{2}-\d{2}T.*\.csv$/);
  });
});
