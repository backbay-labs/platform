/**
 * useFileProcessor Hook
 * Manages file upload state and processing
 */

import { useState, useCallback, useRef } from 'react';
import type {
  UploadedFile,
  ProcessedFile,
  UploadState,
  FileAnalysis,
} from '../../../../lib/sigil/upload/types';
import {
  getFileType,
  MAX_FILE_SIZE,
  ALL_SUPPORTED_TYPES,
} from '../../../../lib/sigil/upload/types';
import { analyzeImage, createImageThumbnail } from '../../../../lib/sigil/upload/imageProcessor';
import { analyzeVideo, createVideoThumbnail } from '../../../../lib/sigil/upload/videoProcessor';
import { analyzePDF, createPDFThumbnail } from '../../../../lib/sigil/upload/pdfProcessor';
import { analyzeText, createTextPreview } from '../../../../lib/sigil/upload/textProcessor';

export interface FileProcessorOptions {
  /** Callback when a file processing error occurs */
  onError?: (error: string) => void;
}

export interface FileProcessorHook {
  state: UploadState;
  addFiles: (files: FileList | File[]) => Promise<void>;
  removeFile: (id: string) => void;
  setActiveFile: (id: string | null) => void;
  clearFiles: () => void;
  setDragging: (isDragging: boolean) => void;
  getActiveFile: () => ProcessedFile | null;
  acceptedTypes: string;
}

function generateId(): string {
  return `file-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

export function useFileProcessor(options?: FileProcessorOptions): FileProcessorHook {
  const onError = options?.onError;

  const [state, setState] = useState<UploadState>({
    files: [],
    activeFileId: null,
    isUploading: false,
    isDragging: false,
  });

  const processingRef = useRef<Set<string>>(new Set());

  const processFile = useCallback(async (file: File): Promise<ProcessedFile | null> => {
    const fileType = getFileType(file.type);

    if (!fileType) {
      console.warn(`Unsupported file type: ${file.type}`);
      onError?.(`Unsupported file type: ${file.name}`);
      return null;
    }

    if (file.size > MAX_FILE_SIZE) {
      const sizeMB = Math.round(file.size / 1024 / 1024);
      console.warn(`File too large: ${file.name} (${file.size} bytes)`);
      onError?.(`File too large (${sizeMB}MB). Maximum is 50MB.`);
      return null;
    }

    const id = generateId();
    const url = URL.createObjectURL(file);

    const uploadedFile: UploadedFile = {
      id,
      name: file.name,
      type: fileType,
      mimeType: file.type,
      size: file.size,
      url,
      file,
      uploadedAt: new Date(),
    };

    // Create initial processing entry
    const processingFile: ProcessedFile = {
      file: uploadedFile,
      analysis: null as unknown as FileAnalysis,
      preview: '',
      isProcessing: true,
    };

    return processingFile;
  }, [onError]);

  const analyzeFile = useCallback(async (processedFile: ProcessedFile): Promise<ProcessedFile> => {
    const { file } = processedFile;

    try {
      let analysis: FileAnalysis;
      let preview: string;

      switch (file.type) {
        case 'image': {
          const data = await analyzeImage(file.file);
          analysis = { type: 'image', data };
          preview = await createImageThumbnail(file.file);
          break;
        }
        case 'video': {
          const data = await analyzeVideo(file.file);
          analysis = { type: 'video', data };
          preview = await createVideoThumbnail(file.file);
          break;
        }
        case 'pdf': {
          const data = await analyzePDF(file.file);
          analysis = { type: 'pdf', data };
          preview = await createPDFThumbnail(file.file);
          break;
        }
        case 'text': {
          const data = await analyzeText(file.file);
          analysis = { type: 'text', data };
          preview = createTextPreview(data.content, 200);
          break;
        }
        default:
          throw new Error(`Unknown file type: ${file.type}`);
      }

      return {
        ...processedFile,
        analysis,
        preview,
        isProcessing: false,
      };
    } catch (error) {
      console.error(`Error analyzing file ${file.name}:`, error);
      const errorMsg = error instanceof Error ? error.message : 'Analysis failed';
      onError?.(`Failed to analyze ${file.name}: ${errorMsg}`);
      return {
        ...processedFile,
        isProcessing: false,
        error: errorMsg,
      };
    }
  }, [onError]);

  const addFiles = useCallback(async (files: FileList | File[]) => {
    const fileArray = Array.from(files);

    setState(prev => ({ ...prev, isUploading: true }));

    const processedFiles: ProcessedFile[] = [];

    for (const file of fileArray) {
      const processed = await processFile(file);
      if (processed) {
        processedFiles.push(processed);
      }
    }

    // Add files to state immediately (showing processing state)
    setState(prev => ({
      ...prev,
      files: [...prev.files, ...processedFiles],
      activeFileId: prev.activeFileId || processedFiles[0]?.file.id || null,
    }));

    // Process each file in background
    for (const pf of processedFiles) {
      if (processingRef.current.has(pf.file.id)) continue;
      processingRef.current.add(pf.file.id);

      analyzeFile(pf).then(analyzed => {
        processingRef.current.delete(pf.file.id);

        setState(prev => ({
          ...prev,
          files: prev.files.map(f =>
            f.file.id === analyzed.file.id ? analyzed : f
          ),
        }));
      });
    }

    setState(prev => ({ ...prev, isUploading: false }));
  }, [processFile, analyzeFile]);

  const removeFile = useCallback((id: string) => {
    setState(prev => {
      const file = prev.files.find(f => f.file.id === id);
      if (file) {
        URL.revokeObjectURL(file.file.url);
      }

      const newFiles = prev.files.filter(f => f.file.id !== id);
      const newActiveId = prev.activeFileId === id
        ? (newFiles[0]?.file.id || null)
        : prev.activeFileId;

      return {
        ...prev,
        files: newFiles,
        activeFileId: newActiveId,
      };
    });
  }, []);

  const setActiveFile = useCallback((id: string | null) => {
    setState(prev => ({ ...prev, activeFileId: id }));
  }, []);

  const clearFiles = useCallback(() => {
    setState(prev => {
      prev.files.forEach(f => URL.revokeObjectURL(f.file.url));
      return {
        files: [],
        activeFileId: null,
        isUploading: false,
        isDragging: false,
      };
    });
  }, []);

  const setDragging = useCallback((isDragging: boolean) => {
    setState(prev => ({ ...prev, isDragging }));
  }, []);

  const getActiveFile = useCallback((): ProcessedFile | null => {
    return state.files.find(f => f.file.id === state.activeFileId) || null;
  }, [state.files, state.activeFileId]);

  const acceptedTypes = ALL_SUPPORTED_TYPES.join(',');

  return {
    state,
    addFiles,
    removeFile,
    setActiveFile,
    clearFiles,
    setDragging,
    getActiveFile,
    acceptedTypes,
  };
}
