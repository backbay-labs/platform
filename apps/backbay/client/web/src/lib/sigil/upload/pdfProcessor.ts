/**
 * PDF Processor
 * Extracts text and images from uploaded PDFs
 * Uses PDF.js for parsing
 */

import type { PDFAnalysis, PDFPage } from './types';

// PDF.js will be loaded dynamically
let pdfjsLib: any = null;

/**
 * Load PDF.js library dynamically
 */
async function loadPdfJs(): Promise<any> {
  if (pdfjsLib) return pdfjsLib;

  // Check if already loaded globally
  if (typeof window !== 'undefined' && (window as any).pdfjsLib) {
    pdfjsLib = (window as any).pdfjsLib;
    return pdfjsLib;
  }

  // For now, return a mock that extracts basic info
  // In production, you'd load PDF.js from CDN or bundle it
  return null;
}

/**
 * Analyze an uploaded PDF
 */
export async function analyzePDF(file: File): Promise<PDFAnalysis> {
  const pdfjs = await loadPdfJs();

  if (pdfjs) {
    return analyzePDFWithLib(file, pdfjs);
  }

  // Fallback: Basic analysis without PDF.js
  return analyzePDFBasic(file);
}

/**
 * Analyze PDF using PDF.js library
 */
async function analyzePDFWithLib(file: File, pdfjs: any): Promise<PDFAnalysis> {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;

  const pages: PDFPage[] = [];
  let fullText = '';

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const text = textContent.items.map((item: any) => item.str).join(' ');

    pages.push({
      pageNumber: i,
      text,
      images: [],
    });

    fullText += text + '\n';
  }

  const suggestedIntentions = extractIntentionsFromText(fullText);
  const wordFrequency = calculateWordFrequency(fullText);

  return {
    pageCount: pdf.numPages,
    pages,
    fullText,
    extractedImages: [],
    suggestedIntentions,
    wordFrequency,
  };
}

/**
 * Basic PDF analysis without external library
 */
async function analyzePDFBasic(file: File): Promise<PDFAnalysis> {
  // Read file as text (may contain some readable content)
  const text = await readFileAsText(file);

  // Try to extract any text content
  const extractedText = extractTextFromPDFBytes(text);

  const suggestedIntentions = extractIntentionsFromText(extractedText);
  const wordFrequency = calculateWordFrequency(extractedText);

  return {
    pageCount: 1, // Unknown without PDF.js
    pages: [{
      pageNumber: 1,
      text: extractedText,
      images: [],
    }],
    fullText: extractedText,
    extractedImages: [],
    suggestedIntentions,
    wordFrequency,
  };
}

/**
 * Read file as text
 */
async function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

/**
 * Extract text from PDF bytes (basic extraction)
 */
function extractTextFromPDFBytes(content: string): string {
  // Look for text between parentheses in PDF streams
  const textMatches: string[] = [];

  // Find text objects in PDF
  const regex = /\(([^)]+)\)/g;
  let match;

  while ((match = regex.exec(content)) !== null) {
    const text = match[1];
    // Filter out binary/encoded content
    if (text.length > 2 && /^[\x20-\x7E\s]+$/.test(text)) {
      textMatches.push(text);
    }
  }

  // Also look for Unicode text
  const unicodeRegex = /<([0-9A-Fa-f]+)>/g;
  while ((match = unicodeRegex.exec(content)) !== null) {
    try {
      const hex = match[1];
      let text = '';
      for (let i = 0; i < hex.length; i += 4) {
        const code = parseInt(hex.substr(i, 4), 16);
        if (code >= 32 && code < 127) {
          text += String.fromCharCode(code);
        }
      }
      if (text.length > 2) {
        textMatches.push(text);
      }
    } catch {
      // Ignore parsing errors
    }
  }

  return textMatches.join(' ').trim() || 'Unable to extract text from PDF. Consider using text mode.';
}

/**
 * Extract intentions from text content
 */
function extractIntentionsFromText(text: string): string[] {
  const intentions: string[] = [];

  // Keywords to intention mapping
  const keywordMap: Record<string, string[]> = {
    success: ['achievement', 'success'],
    growth: ['growth', 'expansion'],
    love: ['love', 'connection'],
    peace: ['peace', 'harmony'],
    power: ['power', 'strength'],
    wisdom: ['wisdom', 'knowledge'],
    health: ['vitality', 'wellness'],
    wealth: ['abundance', 'prosperity'],
    creativity: ['creativity', 'inspiration'],
    protection: ['protection', 'safety'],
    transformation: ['transformation', 'change'],
    clarity: ['clarity', 'focus'],
    balance: ['balance', 'equilibrium'],
    joy: ['joy', 'happiness'],
    purpose: ['purpose', 'meaning'],
  };

  const lowerText = text.toLowerCase();

  for (const [keyword, mappedIntentions] of Object.entries(keywordMap)) {
    if (lowerText.includes(keyword)) {
      intentions.push(...mappedIntentions);
    }
  }

  // Deduplicate and limit
  return [...new Set(intentions)].slice(0, 5);
}

/**
 * Calculate word frequency
 */
function calculateWordFrequency(text: string): { word: string; count: number }[] {
  // Common words to exclude
  const stopWords = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'is', 'are', 'was', 'were',
    'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
    'will', 'would', 'could', 'should', 'may', 'might', 'must', 'can',
    'to', 'of', 'in', 'for', 'on', 'with', 'at', 'by', 'from', 'as',
    'into', 'through', 'during', 'before', 'after', 'above', 'below',
    'between', 'under', 'again', 'further', 'then', 'once', 'here',
    'there', 'when', 'where', 'why', 'how', 'all', 'each', 'few',
    'more', 'most', 'other', 'some', 'such', 'no', 'nor', 'not',
    'only', 'own', 'same', 'so', 'than', 'too', 'very', 'just',
    'that', 'this', 'these', 'those', 'it', 'its', 'i', 'you', 'he',
    'she', 'we', 'they', 'what', 'which', 'who', 'whom',
  ]);

  // Tokenize and count
  const words = text.toLowerCase()
    .replace(/[^a-z\s]/g, '')
    .split(/\s+/)
    .filter(word => word.length > 2 && !stopWords.has(word));

  const frequency: Map<string, number> = new Map();

  for (const word of words) {
    frequency.set(word, (frequency.get(word) || 0) + 1);
  }

  // Sort by frequency and return top words
  return Array.from(frequency.entries())
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 20);
}

/**
 * Create PDF thumbnail (first page preview)
 */
export async function createPDFThumbnail(file: File): Promise<string> {
  const pdfjs = await loadPdfJs();

  if (pdfjs) {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
      const page = await pdf.getPage(1);

      const scale = 0.5;
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;

      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Failed to get context');

      await page.render({ canvasContext: ctx, viewport }).promise;

      return canvas.toDataURL('image/jpeg', 0.8);
    } catch {
      // Fall through to default thumbnail
    }
  }

  // Return a placeholder for PDFs without PDF.js
  return createPDFPlaceholder();
}

/**
 * Create a placeholder thumbnail for PDFs
 */
function createPDFPlaceholder(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 150;
  canvas.height = 200;

  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Background
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // PDF icon
  ctx.fillStyle = '#d4a84b';
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PDF', canvas.width / 2, canvas.height / 2);

  // Border
  ctx.strokeStyle = '#333';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, canvas.width - 2, canvas.height - 2);

  return canvas.toDataURL('image/png');
}
