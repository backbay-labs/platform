/**
 * FileUpload Component
 * Drag-and-drop file upload zone with visual feedback
 */

import React, { useRef, useCallback } from 'react';
import { formatFileSize, ALL_SUPPORTED_TYPES } from '../../../../lib/sigil/upload/types';
import type { FileProcessorHook } from './useFileProcessor';
import styles from './FileUpload.module.css';

interface FileUploadProps {
  processor: FileProcessorHook;
  onFileSelect?: () => void;
}

export function FileUpload({ processor, onFileSelect }: FileUploadProps): React.ReactElement {
  const { state, addFiles, setDragging, acceptedTypes } = processor;
  const inputRef = useRef<HTMLInputElement>(null);
  const dropRef = useRef<HTMLDivElement>(null);

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(true);
  }, [setDragging]);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    // Only set dragging false if we're leaving the drop zone entirely
    const rect = dropRef.current?.getBoundingClientRect();
    if (rect) {
      const { clientX, clientY } = e;
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        setDragging(false);
      }
    }
  }, [setDragging]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);

    const { files } = e.dataTransfer;
    if (files.length > 0) {
      await addFiles(files);
      onFileSelect?.();
    }
  }, [addFiles, setDragging, onFileSelect]);

  const handleInputChange = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const { files } = e.target;
    if (files && files.length > 0) {
      await addFiles(files);
      onFileSelect?.();
    }
    // Reset input so same file can be selected again
    e.target.value = '';
  }, [addFiles, onFileSelect]);

  const handleClick = useCallback(() => {
    inputRef.current?.click();
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      inputRef.current?.click();
    }
  }, []);

  return (
    <div
      ref={dropRef}
      className={`${styles.dropZone} ${state.isDragging ? styles.dragging : ''} ${state.isUploading ? styles.uploading : ''}`}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      role="button"
      tabIndex={0}
      aria-label="Upload files"
    >
      <input
        ref={inputRef}
        type="file"
        accept={acceptedTypes}
        multiple
        onChange={handleInputChange}
        className={styles.hiddenInput}
        aria-hidden="true"
      />

      <div className={styles.content}>
        <div className={styles.icon}>
          {state.isDragging ? (
            <DropIcon />
          ) : state.isUploading ? (
            <LoadingIcon />
          ) : (
            <UploadIcon />
          )}
        </div>

        <div className={styles.text}>
          {state.isDragging ? (
            <span className={styles.primary}>Release to upload</span>
          ) : state.isUploading ? (
            <span className={styles.primary}>Processing...</span>
          ) : (
            <>
              <span className={styles.primary}>
                Drop files here or <span className={styles.link}>browse</span>
              </span>
              <span className={styles.secondary}>
                Images, videos, PDFs, or text files
              </span>
              <span className={styles.hint}>
                Max {formatFileSize(50 * 1024 * 1024)}
              </span>
            </>
          )}
        </div>
      </div>

      {state.isDragging && <div className={styles.overlay} />}
    </div>
  );
}

function UploadIcon(): React.ReactElement {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M24 32V16M24 16L18 22M24 16L30 22"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8 32V36C8 38.2091 9.79086 40 12 40H36C38.2091 40 40 38.2091 40 36V32"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DropIcon(): React.ReactElement {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M24 16V32M24 32L18 26M24 32L30 26"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="24"
        cy="24"
        r="20"
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray="4 4"
      />
    </svg>
  );
}

function LoadingIcon(): React.ReactElement {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle
        cx="24"
        cy="24"
        r="20"
        stroke="currentColor"
        strokeWidth="2"
        strokeOpacity="0.3"
      />
      <path
        d="M24 4C35.0457 4 44 12.9543 44 24"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      >
        <animateTransform
          attributeName="transform"
          type="rotate"
          from="0 24 24"
          to="360 24 24"
          dur="1s"
          repeatCount="indefinite"
        />
      </path>
    </svg>
  );
}

export default FileUpload;
