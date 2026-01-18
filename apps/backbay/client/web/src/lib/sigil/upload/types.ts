/**
 * File Upload Type Definitions
 * Types for processing uploaded media for sigil generation
 */

export type UploadFileType = 'image' | 'video' | 'pdf' | 'text';

export interface UploadedFile {
  id: string;
  name: string;
  type: UploadFileType;
  mimeType: string;
  size: number;
  url: string; // Object URL for preview
  file: File;
  uploadedAt: Date;
}

export interface ExtractedColor {
  hex: string;
  rgb: { r: number; g: number; b: number };
  percentage: number;
  name?: string;
}

export interface ExtractedShape {
  type: 'circle' | 'rectangle' | 'triangle' | 'line' | 'curve' | 'complex';
  bounds: { x: number; y: number; width: number; height: number };
  confidence: number;
}

export interface ImageAnalysis {
  dominantColors: ExtractedColor[];
  brightness: number; // 0-1
  contrast: number; // 0-1
  shapes: ExtractedShape[];
  edgeDensity: number; // 0-1 how "busy" the image is
  aspectRatio: number;
  suggestedPalette: import('../types').SigilPalette;
  suggestedStyle: import('../types').SigilStyle;
  suggestedIntentions: string[];
}

export interface VideoFrame {
  timestamp: number;
  imageData: ImageData;
  thumbnail?: string; // Data URL
}

export interface VideoAnalysis {
  duration: number;
  frameRate: number;
  keyFrames: VideoFrame[];
  dominantColors: ExtractedColor[];
  motionIntensity: number; // 0-1 how much movement
  suggestedStyle: import('../types').SigilStyle;
  suggestedIntentions: string[];
}

export interface PDFPage {
  pageNumber: number;
  text: string;
  images: string[]; // Data URLs of extracted images
  thumbnail?: string;
}

export interface PDFAnalysis {
  pageCount: number;
  pages: PDFPage[];
  fullText: string;
  extractedImages: string[];
  suggestedIntentions: string[];
  wordFrequency: { word: string; count: number }[];
}

export interface TextAnalysis {
  content: string;
  wordCount: number;
  sentenceCount: number;
  keywords: string[];
  sentiment: 'positive' | 'negative' | 'neutral';
  suggestedIntentions: string[];
  suggestedStyle: import('../types').SigilStyle;
}

export type FileAnalysis =
  | { type: 'image'; data: ImageAnalysis }
  | { type: 'video'; data: VideoAnalysis }
  | { type: 'pdf'; data: PDFAnalysis }
  | { type: 'text'; data: TextAnalysis };

export interface ProcessedFile {
  file: UploadedFile;
  analysis: FileAnalysis;
  preview: string; // Data URL or thumbnail
  isProcessing: boolean;
  error?: string;
}

export interface UploadState {
  files: ProcessedFile[];
  activeFileId: string | null;
  isUploading: boolean;
  isDragging: boolean;
}

// Supported file types
export const SUPPORTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml'];
export const SUPPORTED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
export const SUPPORTED_PDF_TYPES = ['application/pdf'];
export const SUPPORTED_TEXT_TYPES = ['text/plain', 'text/markdown', 'text/csv', 'application/json'];

export const ALL_SUPPORTED_TYPES = [
  ...SUPPORTED_IMAGE_TYPES,
  ...SUPPORTED_VIDEO_TYPES,
  ...SUPPORTED_PDF_TYPES,
  ...SUPPORTED_TEXT_TYPES,
];

export const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

export function getFileType(mimeType: string): UploadFileType | null {
  if (SUPPORTED_IMAGE_TYPES.includes(mimeType)) return 'image';
  if (SUPPORTED_VIDEO_TYPES.includes(mimeType)) return 'video';
  if (SUPPORTED_PDF_TYPES.includes(mimeType)) return 'pdf';
  if (SUPPORTED_TEXT_TYPES.includes(mimeType)) return 'text';
  return null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
