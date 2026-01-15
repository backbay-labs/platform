/**
 * StyleframeViewer - Multi-view Styleframe Comparison Tool
 *
 * Displays rendered styleframes with:
 * - Full-size preview with navigation
 * - Thumbnail strip for quick switching
 * - Palette extraction overlay
 * - Comparison mode (A/B toggle)
 */

import React, { useState, useCallback, useMemo } from "react";
import "./art-direction.css";

interface Styleframe {
  id: string;
  name: string;
  viewType: "wide_establishing" | "medium_corner" | "close_material" | "lighting_mood" | "clay_render";
  url: string;
  width: number;
  height: number;
  dominantColors?: string[];
}

interface StyleframeViewerProps {
  styleframes: Styleframe[];
  themeName: string;
  onStyleframeSelect?: (styleframe: Styleframe) => void;
  showPaletteOverlay?: boolean;
}

const VIEW_TYPE_LABELS: Record<Styleframe["viewType"], string> = {
  wide_establishing: "Wide Establishing",
  medium_corner: "Medium Corner",
  close_material: "Close Material",
  lighting_mood: "Lighting Mood",
  clay_render: "Clay Render",
};

function PaletteOverlay({ colors }: { colors: string[] }) {
  if (!colors.length) return null;

  return (
    <div className="art-palette-overlay">
      <span className="art-palette-overlay__label">Detected</span>
      <div className="art-palette-overlay__colors">
        {colors.map((color, i) => (
          <div
            key={i}
            className="art-palette-overlay__swatch"
            style={{ backgroundColor: color }}
            title={color}
          />
        ))}
      </div>
    </div>
  );
}

export function StyleframeViewer({
  styleframes,
  themeName,
  onStyleframeSelect,
  showPaletteOverlay = true,
}: StyleframeViewerProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isZoomed, setIsZoomed] = useState(false);

  const activeStyleframe = styleframes[activeIndex];

  const handlePrev = useCallback(() => {
    setActiveIndex((i) => (i > 0 ? i - 1 : styleframes.length - 1));
  }, [styleframes.length]);

  const handleNext = useCallback(() => {
    setActiveIndex((i) => (i < styleframes.length - 1 ? i + 1 : 0));
  }, [styleframes.length]);

  const handleThumbnailClick = useCallback(
    (index: number) => {
      setActiveIndex(index);
      if (onStyleframeSelect) {
        onStyleframeSelect(styleframes[index]);
      }
    },
    [styleframes, onStyleframeSelect]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        handlePrev();
      } else if (e.key === "ArrowRight") {
        handleNext();
      } else if (e.key === "Escape") {
        setIsZoomed(false);
      }
    },
    [handlePrev, handleNext]
  );

  if (!styleframes.length) {
    return (
      <div className="art-styleframe-viewer art-styleframe-viewer--empty">
        <div className="art-styleframe-viewer__placeholder">
          <span className="art-styleframe-viewer__icon">🖼</span>
          <span>No styleframes available</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className="art-styleframe-viewer"
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      {/* Header */}
      <div className="art-styleframe-viewer__header">
        <h3 className="art-styleframe-viewer__title">
          Styleframes: {themeName}
        </h3>
        <div className="art-styleframe-viewer__nav">
          <button
            className="art-styleframe-nav-btn"
            onClick={handlePrev}
            disabled={styleframes.length <= 1}
            aria-label="Previous styleframe"
          >
            ←
          </button>
          <span className="art-styleframe-counter">
            {activeIndex + 1} / {styleframes.length}
          </span>
          <button
            className="art-styleframe-nav-btn"
            onClick={handleNext}
            disabled={styleframes.length <= 1}
            aria-label="Next styleframe"
          >
            →
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="art-styleframe-viewer__content">
        {/* Main Preview */}
        <div
          className={`art-styleframe-viewer__main ${
            isZoomed ? "art-styleframe-viewer__main--zoomed" : ""
          }`}
          onClick={() => setIsZoomed(!isZoomed)}
        >
          {activeStyleframe && (
            <>
              <img
                src={activeStyleframe.url}
                alt={activeStyleframe.name}
                draggable={false}
              />
              {showPaletteOverlay && activeStyleframe.dominantColors && (
                <PaletteOverlay colors={activeStyleframe.dominantColors} />
              )}
              <div className="art-styleframe-viewer__view-label">
                {VIEW_TYPE_LABELS[activeStyleframe.viewType]}
              </div>
            </>
          )}
        </div>

        {/* Sidebar with Thumbnails */}
        <div className="art-styleframe-viewer__sidebar">
          <h4 className="art-section-title">Views</h4>
          <div className="art-styleframe-thumbs">
            {styleframes.map((sf, index) => (
              <button
                key={sf.id}
                className={`art-styleframe-thumb ${
                  index === activeIndex ? "art-styleframe-thumb--active" : ""
                }`}
                onClick={() => handleThumbnailClick(index)}
              >
                <img
                  className="art-styleframe-thumb__img"
                  src={sf.url}
                  alt={sf.name}
                  loading="lazy"
                />
                <div className="art-styleframe-thumb__info">
                  <div className="art-styleframe-thumb__name">
                    {VIEW_TYPE_LABELS[sf.viewType]}
                  </div>
                  <div className="art-styleframe-thumb__meta">
                    {sf.width}×{sf.height}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * StyleframeComparison - A/B comparison between two styleframe sets
 */
interface StyleframeComparisonProps {
  beforeStyleframes: Styleframe[];
  afterStyleframes: Styleframe[];
  beforeLabel: string;
  afterLabel: string;
}

export function StyleframeComparison({
  beforeStyleframes,
  afterStyleframes,
  beforeLabel,
  afterLabel,
}: StyleframeComparisonProps) {
  const [viewType, setViewType] = useState<Styleframe["viewType"]>("wide_establishing");
  const [splitPosition, setSplitPosition] = useState(50);

  const beforeFrame = useMemo(
    () => beforeStyleframes.find((sf) => sf.viewType === viewType),
    [beforeStyleframes, viewType]
  );

  const afterFrame = useMemo(
    () => afterStyleframes.find((sf) => sf.viewType === viewType),
    [afterStyleframes, viewType]
  );

  const viewTypes: Styleframe["viewType"][] = [
    "wide_establishing",
    "medium_corner",
    "close_material",
    "lighting_mood",
    "clay_render",
  ];

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    setSplitPosition(Math.max(5, Math.min(95, x)));
  }, []);

  return (
    <div className="art-styleframe-comparison">
      {/* View Type Selector */}
      <div className="art-comparison-tabs">
        {viewTypes.map((vt) => (
          <button
            key={vt}
            className={`art-tab ${viewType === vt ? "art-tab--active" : ""}`}
            onClick={() => setViewType(vt)}
          >
            {VIEW_TYPE_LABELS[vt]}
          </button>
        ))}
      </div>

      {/* Split Comparison View */}
      <div
        className="art-comparison-split"
        onMouseMove={handleMouseMove}
      >
        {/* Before (left side) */}
        <div
          className="art-comparison-side art-comparison-side--before"
          style={{ clipPath: `inset(0 ${100 - splitPosition}% 0 0)` }}
        >
          {beforeFrame && (
            <img src={beforeFrame.url} alt={beforeLabel} draggable={false} />
          )}
          <div className="art-comparison-label">{beforeLabel}</div>
        </div>

        {/* After (right side) */}
        <div
          className="art-comparison-side art-comparison-side--after"
          style={{ clipPath: `inset(0 0 0 ${splitPosition}%)` }}
        >
          {afterFrame && (
            <img src={afterFrame.url} alt={afterLabel} draggable={false} />
          )}
          <div className="art-comparison-label">{afterLabel}</div>
        </div>

        {/* Divider */}
        <div
          className="art-comparison-divider"
          style={{ left: `${splitPosition}%` }}
        >
          <div className="art-comparison-divider__handle">⟷</div>
        </div>
      </div>
    </div>
  );
}

export default StyleframeViewer;
