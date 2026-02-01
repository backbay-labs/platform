/**
 * MoodboardGenerator - UI for generating moodboard reference images
 *
 * Provides controls for generating images from theme descriptions,
 * creating style-consistent variations, and exploring contrasts.
 *
 * Usage:
 *   <MoodboardGenerator
 *     themeId="cyntra_sigil"
 *     onImagesGenerated={(images) => handleImages(images)}
 *     onAddToMoodboard={(imageId, role) => addToBoard(imageId, role)}
 *   />
 */

import React, { useState, useCallback } from "react";
import "./art-direction.css";

export type GenerationMode = "from_text" | "similar" | "contrast";
export type MoodboardRole =
  | "color"
  | "material"
  | "shape"
  | "lighting"
  | "mood";

export interface GenerateOptions {
  mode: GenerationMode;
  role: MoodboardRole;
  count: number;
  referenceImages?: string[];
  strength?: number;
}

export interface GeneratedImage {
  id: string;
  url: string;
  similarityScore: number;
  prompt?: string;
  generationTime?: number;
}

interface MoodboardGeneratorProps {
  /** Theme ID to generate for */
  themeId: string;
  /** Called when images are generated */
  onImagesGenerated?: (images: GeneratedImage[]) => void;
  /** Called when user adds image to moodboard */
  onAddToMoodboard?: (imageId: string, role: MoodboardRole) => void;
  /** Custom class name */
  className?: string;
  /** Whether generation is available */
  isAvailable?: boolean;
  /** API endpoint override */
  apiEndpoint?: string;
}

const MODE_OPTIONS: { value: GenerationMode; label: string; description: string }[] = [
  {
    value: "from_text",
    label: "From Theme",
    description: "Generate from theme description",
  },
  {
    value: "similar",
    label: "Similar Style",
    description: "Match existing moodboard style",
  },
  {
    value: "contrast",
    label: "Explore Contrasts",
    description: "Generate different approaches",
  },
];

const ROLE_OPTIONS: { value: MoodboardRole; label: string }[] = [
  { value: "mood", label: "Mood" },
  { value: "color", label: "Color" },
  { value: "material", label: "Material" },
  { value: "shape", label: "Shape" },
  { value: "lighting", label: "Lighting" },
];

export function MoodboardGenerator({
  themeId,
  onImagesGenerated,
  onAddToMoodboard,
  className = "",
  isAvailable = true,
  apiEndpoint = "/api/moodboard/generate",
}: MoodboardGeneratorProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImages, setGeneratedImages] = useState<GeneratedImage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selectedImages, setSelectedImages] = useState<Set<string>>(new Set());

  const [options, setOptions] = useState<GenerateOptions>({
    mode: "from_text",
    role: "mood",
    count: 4,
  });

  const handleGenerate = useCallback(async () => {
    if (!isAvailable) {
      setError("Generation service is not available");
      return;
    }

    setIsGenerating(true);
    setError(null);

    try {
      const response = await fetch(apiEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          theme_id: themeId,
          mode: options.mode,
          role: options.role,
          count: options.count,
          strength: options.strength ?? 0.7,
          reference_images: options.referenceImages ?? [],
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || "Generation failed");
      }

      const result = await response.json();
      const images: GeneratedImage[] = result.images || [];

      setGeneratedImages(images);
      onImagesGenerated?.(images);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Generation failed";
      setError(message);
      console.error("Generation error:", err);
    } finally {
      setIsGenerating(false);
    }
  }, [themeId, options, isAvailable, apiEndpoint, onImagesGenerated]);

  const handleAddToMoodboard = useCallback(
    (imageId: string) => {
      onAddToMoodboard?.(imageId, options.role);
      setSelectedImages((prev) => new Set([...prev, imageId]));
    },
    [options.role, onAddToMoodboard]
  );

  const handleAddSelected = useCallback(() => {
    selectedImages.forEach((imageId) => {
      onAddToMoodboard?.(imageId, options.role);
    });
  }, [selectedImages, options.role, onAddToMoodboard]);

  const toggleImageSelection = useCallback((imageId: string) => {
    setSelectedImages((prev) => {
      const next = new Set(prev);
      if (next.has(imageId)) {
        next.delete(imageId);
      } else {
        next.add(imageId);
      }
      return next;
    });
  }, []);

  return (
    <div className={`moodboard-generator ${className}`}>
      <div className="moodboard-generator__header">
        <h3 className="art-section-title">Generate References</h3>
        {!isAvailable && (
          <span className="moodboard-generator__unavailable">
            Service unavailable
          </span>
        )}
      </div>

      <div className="moodboard-generator__options">
        {/* Mode Selection */}
        <div className="art-form-group">
          <label className="art-label">Mode</label>
          <div className="moodboard-generator__mode-buttons">
            {MODE_OPTIONS.map(({ value, label, description }) => (
              <button
                key={value}
                type="button"
                className={`moodboard-generator__mode-btn ${
                  options.mode === value
                    ? "moodboard-generator__mode-btn--active"
                    : ""
                }`}
                onClick={() => setOptions((o) => ({ ...o, mode: value }))}
                disabled={isGenerating}
                title={description}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Role Selection */}
        <div className="art-form-group">
          <label className="art-label">Role</label>
          <select
            className="art-select"
            value={options.role}
            onChange={(e) =>
              setOptions((o) => ({ ...o, role: e.target.value as MoodboardRole }))
            }
            disabled={isGenerating}
          >
            {ROLE_OPTIONS.map(({ value, label }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {/* Count Selection */}
        <div className="art-form-group">
          <label className="art-label">Count</label>
          <input
            type="range"
            className="art-slider"
            min={1}
            max={8}
            value={options.count}
            onChange={(e) =>
              setOptions((o) => ({ ...o, count: parseInt(e.target.value, 10) }))
            }
            disabled={isGenerating}
          />
          <span className="art-slider-value">{options.count}</span>
        </div>

        {/* Strength (for similar/contrast modes) */}
        {options.mode !== "from_text" && (
          <div className="art-form-group">
            <label className="art-label">Style Influence</label>
            <input
              type="range"
              className="art-slider"
              min={0}
              max={100}
              value={(options.strength ?? 0.7) * 100}
              onChange={(e) =>
                setOptions((o) => ({
                  ...o,
                  strength: parseInt(e.target.value, 10) / 100,
                }))
              }
              disabled={isGenerating}
            />
            <span className="art-slider-value">
              {Math.round((options.strength ?? 0.7) * 100)}%
            </span>
          </div>
        )}

        {/* Generate Button */}
        <button
          className="art-btn art-btn--primary moodboard-generator__generate-btn"
          onClick={handleGenerate}
          disabled={isGenerating || !isAvailable}
        >
          {isGenerating ? (
            <>
              <span className="loading-spinner loading-spinner--small" />
              Generating...
            </>
          ) : (
            "Generate"
          )}
        </button>
      </div>

      {/* Error Display */}
      {error && (
        <div className="moodboard-generator__error">
          <span className="error-icon">!</span>
          <span>{error}</span>
          <button
            className="art-btn art-btn--small"
            onClick={() => setError(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Results Grid */}
      {generatedImages.length > 0 && (
        <div className="moodboard-generator__results">
          <div className="moodboard-generator__results-header">
            <h4 className="art-section-subtitle">Generated Images</h4>
            {selectedImages.size > 0 && (
              <button
                className="art-btn art-btn--small art-btn--secondary"
                onClick={handleAddSelected}
              >
                Add {selectedImages.size} to Moodboard
              </button>
            )}
          </div>

          <div className="moodboard-generator__grid">
            {generatedImages.map((img) => (
              <div
                key={img.id}
                className={`moodboard-generator__item ${
                  selectedImages.has(img.id)
                    ? "moodboard-generator__item--selected"
                    : ""
                }`}
                onClick={() => toggleImageSelection(img.id)}
              >
                <img
                  src={img.url}
                  alt="Generated reference"
                  className="moodboard-generator__image"
                />
                <div className="moodboard-generator__item-overlay">
                  <span className="similarity-badge">
                    {(img.similarityScore * 100).toFixed(0)}% match
                  </span>
                  <button
                    className="art-btn art-btn--small"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAddToMoodboard(img.id);
                    }}
                  >
                    Add to Moodboard
                  </button>
                </div>
                {selectedImages.has(img.id) && (
                  <div className="moodboard-generator__item-check">✓</div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {generatedImages.length === 0 && !isGenerating && (
        <div className="moodboard-generator__empty">
          <span className="moodboard-generator__empty-icon">🎨</span>
          <p>Configure options and click Generate to create reference images</p>
        </div>
      )}
    </div>
  );
}

export default MoodboardGenerator;
