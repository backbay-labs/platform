/**
 * File Upload Module
 * Exports all upload processing utilities and types
 */

// Types
export type {
  UploadFileType,
  UploadedFile,
  ExtractedColor,
  ExtractedShape,
  ImageAnalysis,
  VideoFrame,
  VideoAnalysis,
  PDFPage,
  PDFAnalysis,
  TextAnalysis,
  FileAnalysis,
  ProcessedFile,
  UploadState,
} from './types';

export {
  SUPPORTED_IMAGE_TYPES,
  SUPPORTED_VIDEO_TYPES,
  SUPPORTED_PDF_TYPES,
  SUPPORTED_TEXT_TYPES,
  ALL_SUPPORTED_TYPES,
  MAX_FILE_SIZE,
  getFileType,
  formatFileSize,
} from './types';

// Processors
export { analyzeImage, createImageThumbnail } from './imageProcessor';
export { analyzeVideo, createVideoThumbnail } from './videoProcessor';
export { analyzePDF, createPDFThumbnail } from './pdfProcessor';
export { analyzeText, createTextPreview, parseJsonContent } from './textProcessor';
