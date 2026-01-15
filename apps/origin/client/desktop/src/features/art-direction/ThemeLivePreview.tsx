/**
 * ThemeLivePreview - Real-time 3D theme preview component
 *
 * Displays a Godot viewport that updates in real-time as theme
 * settings are changed. Uses WebSocket connection to sync with
 * the theme preview server.
 *
 * Usage:
 *   <ThemeLivePreview
 *     theme={activeTheme}
 *     assetPath="/path/to/asset.glb"
 *     onPreviewReady={() => console.log("Ready")}
 *   />
 */

import React, { useEffect, useRef, useState, useCallback } from "react";
import { useThemePreview, type ThemeData } from "../../hooks/useThemePreview";
import "./art-direction.css";

interface ThemeLivePreviewProps {
  /** Current theme to preview */
  theme: ThemeData | null;
  /** Path to asset to display in preview */
  assetPath: string | null;
  /** Called when preview viewport is ready */
  onPreviewReady?: () => void;
  /** Called when preview encounters an error */
  onPreviewError?: (error: string) => void;
  /** Whether to auto-sync theme changes */
  autoSync?: boolean;
  /** Server URL override */
  serverUrl?: string;
  /** Custom class name */
  className?: string;
}

export function ThemeLivePreview({
  theme,
  assetPath,
  onPreviewReady,
  onPreviewError,
  autoSync = true,
  serverUrl,
  className = "",
}: ThemeLivePreviewProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [viewportReady, setViewportReady] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const {
    connected,
    connecting,
    selectTheme,
    patchTheme,
    error: wsError,
  } = useThemePreview({
    serverUrl,
    autoConnect: true,
    onError: (err) => {
      setPreviewError(err);
      onPreviewError?.(err);
    },
  });

  // Sync theme selection when theme changes
  useEffect(() => {
    if (theme && connected && autoSync) {
      selectTheme(theme.theme_id);
    }
  }, [theme?.theme_id, connected, autoSync, selectTheme]);

  // Live sync palette and shape language changes
  useEffect(() => {
    if (!theme || !connected || !autoSync) return;

    // Debounce rapid changes
    const timer = setTimeout(() => {
      patchTheme({
        palette: theme.palette,
        shape_language: theme.shape_language,
      });
    }, 100);

    return () => clearTimeout(timer);
  }, [
    theme?.palette,
    theme?.shape_language,
    connected,
    autoSync,
    patchTheme,
  ]);

  // Handle iframe load
  const handleIframeLoad = useCallback(() => {
    setViewportReady(true);
    setPreviewError(null);
    onPreviewReady?.();
  }, [onPreviewReady]);

  // Handle iframe error
  const handleIframeError = useCallback(() => {
    const error = "Failed to load preview viewport";
    setPreviewError(error);
    onPreviewError?.(error);
  }, [onPreviewError]);

  // Build preview URL
  const previewUrl = assetPath
    ? `godot://preview?asset=${encodeURIComponent(assetPath)}`
    : null;

  const displayError = previewError || wsError;

  return (
    <div className={`theme-live-preview ${className}`}>
      <div className="theme-live-preview__header">
        <h3 className="art-section-title">Live Preview</h3>
        <div className="theme-live-preview__status">
          <span
            className={`status-indicator ${
              connected
                ? "status-indicator--connected"
                : connecting
                ? "status-indicator--connecting"
                : "status-indicator--disconnected"
            }`}
          />
          <span className="status-text">
            {connected
              ? "Connected"
              : connecting
              ? "Connecting..."
              : "Disconnected"}
          </span>
        </div>
      </div>

      <div className="theme-live-preview__viewport">
        {displayError ? (
          <div className="theme-live-preview__error">
            <span className="error-icon">!</span>
            <span className="error-message">{displayError}</span>
            <button
              className="art-btn art-btn--small"
              onClick={() => setPreviewError(null)}
            >
              Dismiss
            </button>
          </div>
        ) : previewUrl ? (
          <iframe
            ref={iframeRef}
            src={previewUrl}
            title="Theme Preview"
            className={`theme-live-preview__iframe ${
              viewportReady ? "theme-live-preview__iframe--ready" : ""
            }`}
            onLoad={handleIframeLoad}
            onError={handleIframeError}
            sandbox="allow-scripts allow-same-origin"
          />
        ) : (
          <div className="theme-live-preview__placeholder">
            <span className="placeholder-icon">3D</span>
            <span className="placeholder-text">
              Select an asset to preview
            </span>
          </div>
        )}

        {!viewportReady && previewUrl && !displayError && (
          <div className="theme-live-preview__loading">
            <div className="loading-spinner" />
            <span>Loading preview...</span>
          </div>
        )}
      </div>

      {theme && (
        <div className="theme-live-preview__info">
          <div className="preview-info__theme">
            <span className="preview-info__label">Theme:</span>
            <span className="preview-info__value">{theme.name}</span>
          </div>
          <div className="preview-info__palette">
            {["dominant", "secondary", "accent"].map((slot) => {
              const color = theme.palette[slot as keyof typeof theme.palette];
              if (typeof color === "object" && "hex" in color) {
                return (
                  <div
                    key={slot}
                    className="preview-info__swatch"
                    style={{ backgroundColor: color.hex }}
                    title={`${slot}: ${color.hex}`}
                  />
                );
              }
              return null;
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * ThemePreviewControls - UI controls for theme preview settings
 */
interface ThemePreviewControlsProps {
  theme: ThemeData | null;
  onThemeChange: (updates: Partial<ThemeData>) => void;
  disabled?: boolean;
}

export function ThemePreviewControls({
  theme,
  onThemeChange,
  disabled = false,
}: ThemePreviewControlsProps) {
  if (!theme) {
    return (
      <div className="theme-preview-controls theme-preview-controls--empty">
        <p>Select a theme to adjust preview settings</p>
      </div>
    );
  }

  const handleSliderChange = (
    category: "shape_language",
    key: string,
    value: number
  ) => {
    onThemeChange({
      [category]: {
        ...theme[category],
        [key]: value,
      },
    });
  };

  const sliders = [
    {
      key: "geometry_softness",
      label: "Geometry",
      left: "Hard",
      right: "Soft",
    },
    {
      key: "ornamentation_level",
      label: "Detail",
      left: "Minimal",
      right: "Ornate",
    },
    {
      key: "symmetry_preference",
      label: "Symmetry",
      left: "Asymmetric",
      right: "Symmetric",
    },
  ];

  return (
    <div className="theme-preview-controls">
      <h4 className="art-section-subtitle">Shape Language</h4>
      <div className="preview-controls__sliders">
        {sliders.map(({ key, label, left, right }) => (
          <div key={key} className="preview-controls__slider">
            <div className="slider-header">
              <span className="slider-label">{label}</span>
              <span className="slider-value">
                {(
                  theme.shape_language[
                    key as keyof typeof theme.shape_language
                  ] * 100
                ).toFixed(0)}
                %
              </span>
            </div>
            <div className="slider-container">
              <span className="slider-bound">{left}</span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={
                  theme.shape_language[key as keyof typeof theme.shape_language]
                }
                onChange={(e) =>
                  handleSliderChange(
                    "shape_language",
                    key,
                    parseFloat(e.target.value)
                  )
                }
                disabled={disabled}
                className="art-slider"
              />
              <span className="slider-bound">{right}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * ConnectionStatusBadge - Displays WebSocket connection status
 */
interface ConnectionStatusBadgeProps {
  connected: boolean;
  connecting?: boolean;
  className?: string;
}

export function ConnectionStatusBadge({
  connected,
  connecting = false,
  className = "",
}: ConnectionStatusBadgeProps) {
  return (
    <div
      className={`connection-status-badge ${
        connected
          ? "connection-status-badge--connected"
          : connecting
          ? "connection-status-badge--connecting"
          : "connection-status-badge--disconnected"
      } ${className}`}
    >
      <span className="connection-status-badge__dot" />
      <span className="connection-status-badge__text">
        {connected ? "Live" : connecting ? "Connecting" : "Offline"}
      </span>
    </div>
  );
}

export default ThemeLivePreview;
