/**
 * ViewerModal - Fullscreen 3D asset viewer modal
 *
 * Opens the HolodeckStage in a full-window modal with:
 * - Escape to close
 * - Click backdrop to close
 * - Fullscreen toggle
 * - Asset info overlay
 */

import { memo, useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Canvas } from "@react-three/fiber";
import { Suspense } from "react";
import type { GalleryAsset } from "@/types/ui";
import { StageController } from "../HolodeckStage/StageController";
import { AssetModel } from "../HolodeckStage/AssetModel";
import { FallbackPlane } from "../HolodeckStage/FallbackPlane";
import { ASSET_TYPE_ICONS } from "@/features/gallery/useGalleryState";

// =============================================================================
// Animation Tokens
// =============================================================================

const modalVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.25, ease: "easeOut" } },
  exit: { opacity: 0, transition: { duration: 0.2, ease: "easeIn" } },
};

const contentVariants = {
  hidden: { opacity: 0, scale: 0.95 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1], delay: 0.05 }
  },
  exit: {
    opacity: 0,
    scale: 0.98,
    transition: { duration: 0.15, ease: "easeIn" }
  },
};

// =============================================================================
// Icons
// =============================================================================

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="16" height="16">
      <path d="M4.646 4.646a.5.5 0 0 1 .708 0L8 7.293l2.646-2.647a.5.5 0 0 1 .708.708L8.707 8l2.647 2.646a.5.5 0 0 1-.708.708L8 8.707l-2.646 2.647a.5.5 0 0 1-.708-.708L7.293 8 4.646 5.354a.5.5 0 0 1 0-.708z" />
    </svg>
  );
}

function ExpandIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="16" height="16">
      <path d="M1.5 1a.5.5 0 0 0-.5.5v4a.5.5 0 0 1-1 0v-4A1.5 1.5 0 0 1 1.5 0h4a.5.5 0 0 1 0 1h-4zM10 .5a.5.5 0 0 1 .5-.5h4A1.5 1.5 0 0 1 16 1.5v4a.5.5 0 0 1-1 0v-4a.5.5 0 0 0-.5-.5h-4a.5.5 0 0 1-.5-.5zM.5 10a.5.5 0 0 1 .5.5v4a.5.5 0 0 0 .5.5h4a.5.5 0 0 1 0 1h-4A1.5 1.5 0 0 1 0 14.5v-4a.5.5 0 0 1 .5-.5zm15 0a.5.5 0 0 1 .5.5v4a1.5 1.5 0 0 1-1.5 1.5h-4a.5.5 0 0 1 0-1h4a.5.5 0 0 0 .5-.5v-4a.5.5 0 0 1 .5-.5z" />
    </svg>
  );
}

function ShrinkIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="16" height="16">
      <path d="M5.5 0a.5.5 0 0 1 .5.5v4A1.5 1.5 0 0 1 4.5 6h-4a.5.5 0 0 1 0-1h4a.5.5 0 0 0 .5-.5v-4a.5.5 0 0 1 .5-.5zm5 0a.5.5 0 0 1 .5.5v4a.5.5 0 0 0 .5.5h4a.5.5 0 0 1 0 1h-4A1.5 1.5 0 0 1 10 4.5v-4a.5.5 0 0 1 .5-.5zM0 10.5a.5.5 0 0 1 .5-.5h4A1.5 1.5 0 0 1 6 11.5v4a.5.5 0 0 1-1 0v-4a.5.5 0 0 0-.5-.5h-4a.5.5 0 0 1-.5-.5zm10 0a.5.5 0 0 1 .5-.5h4a.5.5 0 0 1 0 1h-4a.5.5 0 0 0-.5.5v4a.5.5 0 0 1-1 0v-4z" />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="16" height="16">
      <path d="M8 15A7 7 0 1 1 8 1a7 7 0 0 1 0 14zm0 1A8 8 0 1 0 8 0a8 8 0 0 0 0 16z" />
      <path d="m8.93 6.588-2.29.287-.082.38.45.083c.294.07.352.176.288.469l-.738 3.468c-.194.897.105 1.319.808 1.319.545 0 1.178-.252 1.465-.598l.088-.416c-.2.176-.492.246-.686.246-.275 0-.375-.193-.304-.533L8.93 6.588zM9 4.5a1 1 0 1 1-2 0 1 1 0 0 1 2 0z" />
    </svg>
  );
}

function RotateIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" width="16" height="16">
      <path fillRule="evenodd" d="M8 3a5 5 0 1 0 4.546 2.914.5.5 0 0 1 .908-.417A6 6 0 1 1 8 2v1z" />
      <path d="M8 4.466V.534a.25.25 0 0 1 .41-.192l2.36 1.966c.12.1.12.284 0 .384L8.41 4.658A.25.25 0 0 1 8 4.466z" />
    </svg>
  );
}

// =============================================================================
// ViewerModal Stage Content
// =============================================================================

interface StageContentProps {
  asset: GalleryAsset;
  reducedMotion: boolean;
  autoRotate: boolean;
  onLoadComplete: () => void;
  onLoadError: (error: Error) => void;
}

function ViewerStageContent({
  asset,
  reducedMotion,
  autoRotate,
  onLoadComplete,
  onLoadError,
}: StageContentProps) {
  const cameraTarget: [number, number, number] = [0, 1.2, 0];

  return (
    <>
      <StageController
        target={cameraTarget}
        animating={false}
        enableAutoOrbit={autoRotate}
        enableUserControls={!autoRotate}
        reducedMotion={reducedMotion}
      />

      {asset.modelUrl && asset.has3D ? (
        <AssetModel
          modelUrl={asset.modelUrl}
          isGhost={false}
          reducedMotion={reducedMotion}
          onLoad={onLoadComplete}
          onError={onLoadError}
        />
      ) : (
        <FallbackPlane
          type={asset.type}
          name={asset.name}
          thumbnailUrl={asset.thumbnailUrl}
          isGhost={false}
          reducedMotion={reducedMotion}
        />
      )}
    </>
  );
}

// =============================================================================
// ViewerModal Component
// =============================================================================

interface ViewerModalProps {
  asset: GalleryAsset | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ViewerModal = memo(function ViewerModal({
  asset,
  isOpen,
  onClose,
}: ViewerModalProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showInfo, setShowInfo] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Detect reduced motion preference
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // Handle escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isFullscreen) {
          document.exitFullscreen?.();
        } else {
          onClose();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isFullscreen, onClose]);

  // Track fullscreen state
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen && asset) {
      setIsLoading(asset.has3D && !!asset.modelUrl);
      setLoadError(null);
    }
  }, [isOpen, asset]);

  // Toggle fullscreen
  const toggleFullscreen = useCallback(() => {
    const elem = document.querySelector(".viewer-modal-content");
    if (!elem) return;

    if (!document.fullscreenElement) {
      elem.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }, []);

  // Loading callbacks
  const handleLoadComplete = useCallback(() => {
    setIsLoading(false);
    setLoadError(null);
  }, []);

  const handleLoadError = useCallback((error: Error) => {
    setIsLoading(false);
    setLoadError(error.message);
  }, []);

  // Click backdrop to close
  const handleBackdropClick = useCallback((e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  }, [onClose]);

  if (!asset) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="viewer-modal-backdrop"
          variants={modalVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          onClick={handleBackdropClick}
        >
          <motion.div
            className={`viewer-modal-content ${isFullscreen ? "fullscreen" : ""}`}
            variants={contentVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            {/* Header */}
            <div className="viewer-modal-header">
              <div className="viewer-modal-title">
                <span className="viewer-modal-asset-name">{asset.name}</span>
                <span className="viewer-modal-asset-type">
                  {ASSET_TYPE_ICONS[asset.type]} {asset.type}
                </span>
              </div>

              <div className="viewer-modal-actions">
                <button
                  type="button"
                  className={`viewer-modal-btn ${autoRotate ? "active" : ""}`}
                  onClick={() => setAutoRotate(!autoRotate)}
                  title={autoRotate ? "Stop rotation" : "Auto-rotate"}
                >
                  <RotateIcon />
                </button>
                <button
                  type="button"
                  className={`viewer-modal-btn ${showInfo ? "active" : ""}`}
                  onClick={() => setShowInfo(!showInfo)}
                  title={showInfo ? "Hide info" : "Show info"}
                >
                  <InfoIcon />
                </button>
                <button
                  type="button"
                  className="viewer-modal-btn"
                  onClick={toggleFullscreen}
                  title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                >
                  {isFullscreen ? <ShrinkIcon /> : <ExpandIcon />}
                </button>
                <button
                  type="button"
                  className="viewer-modal-btn close"
                  onClick={onClose}
                  title="Close (Esc)"
                >
                  <CloseIcon />
                </button>
              </div>
            </div>

            {/* Stage */}
            <div className="viewer-modal-stage">
              <Canvas
                camera={{ position: [0, 2.5, 6], fov: 45 }}
                dpr={[1, 2]}
                gl={{ antialias: true, alpha: true }}
                style={{ background: "transparent" }}
              >
                <Suspense fallback={null}>
                  <ViewerStageContent
                    asset={asset}
                    reducedMotion={reducedMotion}
                    autoRotate={autoRotate}
                    onLoadComplete={handleLoadComplete}
                    onLoadError={handleLoadError}
                  />
                </Suspense>
              </Canvas>

              {/* Loading overlay */}
              {isLoading && (
                <div className="viewer-modal-loading">
                  <div className="viewer-modal-spinner" />
                  <span>Loading model...</span>
                </div>
              )}

              {/* Error overlay */}
              {loadError && (
                <div className="viewer-modal-error">
                  <span className="viewer-modal-error-icon">!</span>
                  <span>Failed to load model</span>
                  <span className="viewer-modal-error-detail">{loadError}</span>
                </div>
              )}
            </div>

            {/* Info panel */}
            <AnimatePresence>
              {showInfo && (
                <motion.div
                  className="viewer-modal-info"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  transition={{ duration: 0.2 }}
                >
                  <div className="viewer-modal-info-grid">
                    {asset.has3D && (
                      <div className="viewer-modal-info-item">
                        <span className="viewer-modal-info-label">3D Model</span>
                        <span className="viewer-modal-info-value badge">Available</span>
                      </div>
                    )}
                    <div className="viewer-modal-info-item">
                      <span className="viewer-modal-info-label">Fitness</span>
                      <span className={`viewer-modal-info-value ${asset.passed ? "pass" : "fail"}`}>
                        {(asset.fitness * 100).toFixed(0)}%
                      </span>
                    </div>
                    <div className="viewer-modal-info-item">
                      <span className="viewer-modal-info-label">Vertices</span>
                      <span className="viewer-modal-info-value">
                        {asset.vertices?.toLocaleString() ?? "N/A"}
                      </span>
                    </div>
                    <div className="viewer-modal-info-item">
                      <span className="viewer-modal-info-label">Generation</span>
                      <span className="viewer-modal-info-value">{asset.generation}</span>
                    </div>
                    <div className="viewer-modal-info-item">
                      <span className="viewer-modal-info-label">World</span>
                      <span className="viewer-modal-info-value">{asset.world}</span>
                    </div>
                    <div className="viewer-modal-info-item">
                      <span className="viewer-modal-info-label">Materials</span>
                      <span className="viewer-modal-info-value">
                        {asset.materials?.length ?? 0}
                      </span>
                    </div>
                  </div>

                  {asset.tags.length > 0 && (
                    <div className="viewer-modal-tags">
                      {asset.tags.map((tag) => (
                        <span key={tag} className="viewer-modal-tag">{tag}</span>
                      ))}
                    </div>
                  )}

                  <div className="viewer-modal-hint">
                    Drag to rotate • Scroll to zoom • Shift+drag to pan
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
});

export default ViewerModal;
