/**
 * FilePreview Component
 * Displays processed file with analysis results and extraction insights
 */

import React from 'react';
import type { ProcessedFile, ExtractedColor } from '../../../../lib/sigil/upload/types';
import { formatFileSize } from '../../../../lib/sigil/upload/types';
import styles from './FilePreview.module.css';

interface FilePreviewProps {
  file: ProcessedFile;
  isActive?: boolean;
  onSelect?: () => void;
  onRemove?: () => void;
  compact?: boolean;
}

export function FilePreview({
  file,
  isActive = false,
  onSelect,
  onRemove,
  compact = false,
}: FilePreviewProps): React.ReactElement {
  const { file: uploadedFile, analysis, preview, isProcessing, error } = file;

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    onRemove?.();
  };

  if (compact) {
    return (
      <div
        className={`${styles.compactCard} ${isActive ? styles.active : ''}`}
        onClick={onSelect}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && onSelect?.()}
      >
        <div className={styles.compactPreview}>
          {preview ? (
            uploadedFile.type === 'text' ? (
              <div className={styles.textPreview}>{preview}</div>
            ) : (
              <img src={preview} alt={uploadedFile.name} />
            )
          ) : (
            <FileTypeIcon type={uploadedFile.type} />
          )}
          {isProcessing && <div className={styles.processingOverlay}><Spinner /></div>}
        </div>
        <div className={styles.compactInfo}>
          <span className={styles.compactName} title={uploadedFile.name}>
            {uploadedFile.name}
          </span>
          <span className={styles.compactSize}>{formatFileSize(uploadedFile.size)}</span>
        </div>
        {onRemove && (
          <button className={styles.removeBtn} onClick={handleRemove} aria-label="Remove file">
            <CloseIcon />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={`${styles.card} ${isActive ? styles.active : ''}`}>
      <div className={styles.header}>
        <div className={styles.fileInfo}>
          <FileTypeIcon type={uploadedFile.type} />
          <div className={styles.fileDetails}>
            <span className={styles.fileName} title={uploadedFile.name}>
              {uploadedFile.name}
            </span>
            <span className={styles.fileMeta}>
              {formatFileSize(uploadedFile.size)} · {uploadedFile.type.toUpperCase()}
            </span>
          </div>
        </div>
        {onRemove && (
          <button className={styles.removeBtn} onClick={handleRemove} aria-label="Remove file">
            <CloseIcon />
          </button>
        )}
      </div>

      <div className={styles.previewArea}>
        {isProcessing ? (
          <div className={styles.processing}>
            <Spinner />
            <span>Analyzing...</span>
          </div>
        ) : error ? (
          <div className={styles.error}>
            <ErrorIcon />
            <span>{error}</span>
          </div>
        ) : preview ? (
          uploadedFile.type === 'text' ? (
            <div className={styles.textContent}>{preview}</div>
          ) : (
            <img src={preview} alt={uploadedFile.name} className={styles.previewImage} />
          )
        ) : (
          <div className={styles.placeholder}>
            <FileTypeIcon type={uploadedFile.type} large />
          </div>
        )}
      </div>

      {analysis && !isProcessing && (
        <div className={styles.analysisSection}>
          <AnalysisDetails analysis={analysis} />
        </div>
      )}
    </div>
  );
}

interface AnalysisDetailsProps {
  analysis: ProcessedFile['analysis'];
}

function AnalysisDetails({ analysis }: AnalysisDetailsProps): React.ReactElement | null {
  if (!analysis) return null;

  switch (analysis.type) {
    case 'image':
      return (
        <div className={styles.analysisGrid}>
          <AnalysisItem label="Brightness" value={`${Math.round(analysis.data.brightness * 100)}%`} />
          <AnalysisItem label="Contrast" value={`${Math.round(analysis.data.contrast * 100)}%`} />
          <AnalysisItem label="Edge Density" value={`${Math.round(analysis.data.edgeDensity * 100)}%`} />
          <AnalysisItem label="Style" value={analysis.data.suggestedStyle} highlight />
          {analysis.data.dominantColors.length > 0 && (
            <div className={styles.colorRow}>
              <span className={styles.colorLabel}>Colors</span>
              <ColorSwatches colors={analysis.data.dominantColors} />
            </div>
          )}
          {analysis.data.suggestedIntentions.length > 0 && (
            <div className={styles.intentionRow}>
              <span className={styles.intentionLabel}>Intentions</span>
              <IntentionChips intentions={analysis.data.suggestedIntentions} />
            </div>
          )}
        </div>
      );

    case 'video':
      return (
        <div className={styles.analysisGrid}>
          <AnalysisItem label="Duration" value={`${analysis.data.duration.toFixed(1)}s`} />
          <AnalysisItem label="Motion" value={`${Math.round(analysis.data.motionIntensity * 100)}%`} />
          <AnalysisItem label="Style" value={analysis.data.suggestedStyle} highlight />
          {analysis.data.dominantColors.length > 0 && (
            <div className={styles.colorRow}>
              <span className={styles.colorLabel}>Colors</span>
              <ColorSwatches colors={analysis.data.dominantColors} />
            </div>
          )}
          {analysis.data.suggestedIntentions.length > 0 && (
            <div className={styles.intentionRow}>
              <span className={styles.intentionLabel}>Intentions</span>
              <IntentionChips intentions={analysis.data.suggestedIntentions} />
            </div>
          )}
        </div>
      );

    case 'pdf':
      return (
        <div className={styles.analysisGrid}>
          <AnalysisItem label="Pages" value={String(analysis.data.pageCount)} />
          <AnalysisItem label="Words" value={analysis.data.wordFrequency.reduce((s, w) => s + w.count, 0).toLocaleString()} />
          {analysis.data.wordFrequency.length > 0 && (
            <div className={styles.keywordRow}>
              <span className={styles.keywordLabel}>Top Words</span>
              <div className={styles.keywords}>
                {analysis.data.wordFrequency.slice(0, 5).map(w => (
                  <span key={w.word} className={styles.keyword}>{w.word}</span>
                ))}
              </div>
            </div>
          )}
          {analysis.data.suggestedIntentions.length > 0 && (
            <div className={styles.intentionRow}>
              <span className={styles.intentionLabel}>Intentions</span>
              <IntentionChips intentions={analysis.data.suggestedIntentions} />
            </div>
          )}
        </div>
      );

    case 'text':
      return (
        <div className={styles.analysisGrid}>
          <AnalysisItem label="Words" value={analysis.data.wordCount.toLocaleString()} />
          <AnalysisItem label="Sentences" value={String(analysis.data.sentenceCount)} />
          <AnalysisItem label="Sentiment" value={analysis.data.sentiment} highlight />
          <AnalysisItem label="Style" value={analysis.data.suggestedStyle} highlight />
          {analysis.data.keywords.length > 0 && (
            <div className={styles.keywordRow}>
              <span className={styles.keywordLabel}>Keywords</span>
              <div className={styles.keywords}>
                {analysis.data.keywords.slice(0, 5).map(k => (
                  <span key={k} className={styles.keyword}>{k}</span>
                ))}
              </div>
            </div>
          )}
          {analysis.data.suggestedIntentions.length > 0 && (
            <div className={styles.intentionRow}>
              <span className={styles.intentionLabel}>Intentions</span>
              <IntentionChips intentions={analysis.data.suggestedIntentions} />
            </div>
          )}
        </div>
      );

    default:
      return null;
  }
}

function AnalysisItem({ label, value, highlight }: { label: string; value: string; highlight?: boolean }): React.ReactElement {
  return (
    <div className={styles.analysisItem}>
      <span className={styles.itemLabel}>{label}</span>
      <span className={`${styles.itemValue} ${highlight ? styles.highlight : ''}`}>{value}</span>
    </div>
  );
}

function ColorSwatches({ colors }: { colors: ExtractedColor[] }): React.ReactElement {
  return (
    <div className={styles.colorSwatches}>
      {colors.slice(0, 5).map((color, i) => (
        <div
          key={i}
          className={styles.colorSwatch}
          style={{ backgroundColor: color.hex }}
          title={`${color.hex} (${Math.round(color.percentage)}%)`}
        />
      ))}
    </div>
  );
}

function IntentionChips({ intentions }: { intentions: string[] }): React.ReactElement {
  return (
    <div className={styles.intentionChips}>
      {intentions.slice(0, 4).map(intention => (
        <span key={intention} className={styles.intentionChip}>{intention}</span>
      ))}
    </div>
  );
}

function FileTypeIcon({ type, large }: { type: string; large?: boolean }): React.ReactElement {
  const size = large ? 48 : 20;
  const iconProps = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 };

  switch (type) {
    case 'image':
      return (
        <svg {...iconProps} className={styles.typeIcon}>
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <path d="M21 15l-5-5L5 21" />
        </svg>
      );
    case 'video':
      return (
        <svg {...iconProps} className={styles.typeIcon}>
          <rect x="2" y="4" width="20" height="16" rx="2" />
          <polygon points="10,8 16,12 10,16" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'pdf':
      return (
        <svg {...iconProps} className={styles.typeIcon}>
          <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6z" />
          <path d="M14 2v6h6" />
          <path d="M9 13h6M9 17h4" />
        </svg>
      );
    case 'text':
      return (
        <svg {...iconProps} className={styles.typeIcon}>
          <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6z" />
          <path d="M14 2v6h6" />
          <path d="M8 13h8M8 17h5" />
        </svg>
      );
    default:
      return (
        <svg {...iconProps} className={styles.typeIcon}>
          <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6z" />
          <path d="M14 2v6h6" />
        </svg>
      );
  }
}

function CloseIcon(): React.ReactElement {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
      <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function ErrorIcon(): React.ReactElement {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.5" />
      <path d="M12 8v4M12 16h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function Spinner(): React.ReactElement {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" className={styles.spinner}>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeOpacity="0.2" fill="none" />
      <path d="M12 2a10 10 0 019.54 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export default FilePreview;
