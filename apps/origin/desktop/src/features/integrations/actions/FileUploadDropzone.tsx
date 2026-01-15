/**
 * File Upload Dropzone
 *
 * Quick upload component for storage integrations.
 */

import React, { useState, useCallback, useRef } from 'react';
import { useIntegration } from '../context';
import { syncService, type StorageBucket } from '@/services/syncService';

interface FileUploadDropzoneProps {
  integrationId: string;
  bucket?: StorageBucket;
  onUploadComplete?: (result: { publicUrl: string; path: string }) => void;
  onClose?: () => void;
}

interface UploadingFile {
  id: string;
  file: File;
  progress: number;
  status: 'pending' | 'uploading' | 'complete' | 'error';
  error?: string;
  publicUrl?: string;
}

const BUCKET_OPTIONS: { value: StorageBucket; label: string }[] = [
  { value: 'fab-assets', label: 'Fab Assets' },
  { value: 'fab-library', label: 'Fab Library (Public)' },
  { value: 'run-outputs', label: 'Run Outputs (Public)' },
  { value: 'moodboards', label: 'Moodboards' },
  { value: 'models', label: 'Models' },
];

export function FileUploadDropzone({
  integrationId,
  bucket: initialBucket,
  onUploadComplete,
  onClose,
}: FileUploadDropzoneProps) {
  const { isConnected } = useIntegration(integrationId);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [bucket, setBucket] = useState<StorageBucket>(initialBucket || 'fab-assets');
  const [isDragging, setIsDragging] = useState(false);
  const [files, setFiles] = useState<UploadingFile[]>([]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }, []);

  const uploadFile = useCallback(
    async (uploadingFile: UploadingFile) => {
      setFiles((prev) =>
        prev.map((f) =>
          f.id === uploadingFile.id ? { ...f, status: 'uploading' as const } : f
        )
      );

      try {
        const result = await syncService.uploadFile(bucket, uploadingFile.file, {
          onProgress: (progress) => {
            setFiles((prev) =>
              prev.map((f) =>
                f.id === uploadingFile.id
                  ? { ...f, progress: progress.percentage }
                  : f
              )
            );
          },
        });

        setFiles((prev) =>
          prev.map((f) =>
            f.id === uploadingFile.id
              ? {
                  ...f,
                  status: 'complete' as const,
                  progress: 100,
                  publicUrl: result.publicUrl,
                }
              : f
          )
        );

        onUploadComplete?.(result);
      } catch (error) {
        setFiles((prev) =>
          prev.map((f) =>
            f.id === uploadingFile.id
              ? {
                  ...f,
                  status: 'error' as const,
                  error: error instanceof Error ? error.message : 'Upload failed',
                }
              : f
          )
        );
      }
    },
    [bucket, onUploadComplete]
  );

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragging(false);

      const droppedFiles = Array.from(e.dataTransfer.files);
      const newFiles: UploadingFile[] = droppedFiles.map((file) => ({
        id: crypto.randomUUID(),
        file,
        progress: 0,
        status: 'pending' as const,
      }));

      setFiles((prev) => [...prev, ...newFiles]);

      // Start uploads
      for (const uploadingFile of newFiles) {
        await uploadFile(uploadingFile);
      }
    },
    [uploadFile]
  );

  const handleFileSelect = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const selectedFiles = Array.from(e.target.files || []);
      const newFiles: UploadingFile[] = selectedFiles.map((file) => ({
        id: crypto.randomUUID(),
        file,
        progress: 0,
        status: 'pending' as const,
      }));

      setFiles((prev) => [...prev, ...newFiles]);

      // Start uploads
      for (const uploadingFile of newFiles) {
        await uploadFile(uploadingFile);
      }

      // Reset input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    },
    [uploadFile]
  );

  const removeFile = useCallback((id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const clearCompleted = useCallback(() => {
    setFiles((prev) => prev.filter((f) => f.status !== 'complete'));
  }, []);

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  if (!isConnected) {
    return (
      <div className="file-upload-dropzone file-upload-dropzone--disconnected">
        <div className="file-upload-dropzone__empty">
          <span className="file-upload-dropzone__icon">UP</span>
          <p>Connect Supabase to upload files</p>
        </div>
      </div>
    );
  }

  return (
    <div className="file-upload-dropzone">
      <div className="file-upload-dropzone__header">
        <h3>Upload to Storage</h3>
        {onClose && (
          <button className="file-upload-dropzone__close" onClick={onClose}>
            ×
          </button>
        )}
      </div>

      <div className="file-upload-dropzone__bucket">
        <label>Destination:</label>
        <select
          value={bucket}
          onChange={(e) => setBucket(e.target.value as StorageBucket)}
        >
          {BUCKET_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div
        className={`file-upload-dropzone__area ${isDragging ? 'file-upload-dropzone__area--dragging' : ''}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={handleFileSelect}
          style={{ display: 'none' }}
        />
        <div className="file-upload-dropzone__prompt">
          <span className="file-upload-dropzone__icon">
            {isDragging ? 'DRP' : 'BR'}
          </span>
          <p>
            {isDragging
              ? 'Drop files here'
              : 'Drag & drop files or click to browse'}
          </p>
        </div>
      </div>

      {files.length > 0 && (
        <div className="file-upload-dropzone__files">
          <div className="file-upload-dropzone__files-header">
            <span>{files.length} file(s)</span>
            {files.some((f) => f.status === 'complete') && (
              <button
                className="file-upload-dropzone__clear-btn"
                onClick={clearCompleted}
              >
                Clear completed
              </button>
            )}
          </div>

          <div className="file-upload-dropzone__file-list">
            {files.map((f) => (
              <div
                key={f.id}
                className={`file-upload-dropzone__file file-upload-dropzone__file--${f.status}`}
              >
                <div className="file-upload-dropzone__file-info">
                  <span className="file-upload-dropzone__file-name">
                    {f.file.name}
                  </span>
                  <span className="file-upload-dropzone__file-size">
                    {formatFileSize(f.file.size)}
                  </span>
                </div>

                {f.status === 'uploading' && (
                  <div className="file-upload-dropzone__progress">
                    <div
                      className="file-upload-dropzone__progress-bar"
                      style={{ width: `${f.progress}%` }}
                    />
                  </div>
                )}

                {f.status === 'complete' && (
                  <div className="file-upload-dropzone__file-status">
                    <span className="file-upload-dropzone__success">OK</span>
                    {f.publicUrl && (
                      <a
                        href={f.publicUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="file-upload-dropzone__link"
                      >
                        View
                      </a>
                    )}
                  </div>
                )}

                {f.status === 'error' && (
                  <div className="file-upload-dropzone__file-status">
                    <span className="file-upload-dropzone__error" title={f.error}>
                      ERR
                    </span>
                  </div>
                )}

                <button
                  className="file-upload-dropzone__remove"
                  onClick={() => removeFile(f.id)}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default FileUploadDropzone;
