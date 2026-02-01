/**
 * RealmHeroOverlay - Welcome hero overlay shown on first load
 *
 * Semi-transparent overlay that shows when the user first loads the Realm.
 * The 3D scene is visible behind it. When visible, the main HUD is hidden.
 * User must name their realm before proceeding.
 */
import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { TypingAnimation } from "@backbay/bb-ui";
import { SigilIcon } from "@/components/shared/SigilIcon";
import { useRealm } from "../RealmContext";

export interface RealmHeroOverlayProps {
  /** Whether the overlay is visible */
  visible: boolean;
  /** Callback when the overlay should be dismissed */
  onDismiss: () => void;
}

// Generate a random node-style placeholder like "Node 87rs9c"
function generatePlaceholder(): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `Node ${suffix}`;
}

export function RealmHeroOverlay({ visible, onDismiss }: RealmHeroOverlayProps) {
  const { state, renameRealm } = useRealm();
  const { realm, loading } = state;
  const [isExiting, setIsExiting] = useState(false);
  const [realmName, setRealmName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Generate placeholder once on mount
  const placeholder = useMemo(() => generatePlaceholder(), []);

  // Handle proceed with exit animation
  const handleProceed = useCallback(() => {
    if (!realmName.trim()) return;

    // Persist the realm name
    renameRealm(realmName.trim());

    setIsExiting(true);
    setTimeout(() => {
      onDismiss();
    }, 500); // Match animation duration
  }, [realmName, renameRealm, onDismiss]);

  // Handle Enter key to proceed
  useEffect(() => {
    if (!visible || isExiting) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && realmName.trim()) {
        handleProceed();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [visible, isExiting, realmName, handleProceed]);

  // Auto-focus input when visible
  useEffect(() => {
    if (visible && inputRef.current) {
      // Small delay to let animation start
      setTimeout(() => inputRef.current?.focus(), 300);
    }
  }, [visible]);

  if (!visible) return null;
  if (loading) return null;

  const canProceed = realmName.trim().length > 0;

  return (
    <div
      className={`realm-hero-overlay ${isExiting ? "realm-hero-overlay--exiting" : ""}`}
      role="dialog"
      aria-label="Name your realm"
    >
      {/* Gradient overlay background */}
      <div className="realm-hero-backdrop" />

      {/* Hero content */}
      <div className="realm-hero-content" onClick={(e) => e.stopPropagation()}>
        {/* Sigil */}
        <div className="realm-hero-sigil">
          <div className="realm-hero-sigil-glow" />
          <SigilIcon name="hexcore" size={64} />
        </div>

        {/* Title with input */}
        <h1 className="realm-hero-title">
          <span className="realm-hero-title-welcome">Welcome to</span>
          <div className="realm-hero-name-input-wrapper">
            <input
              ref={inputRef}
              type="text"
              className="realm-hero-name-input"
              value={realmName}
              onChange={(e) => setRealmName(e.target.value)}
              aria-label="Realm name"
              autoComplete="off"
              spellCheck={false}
            />
            {/* Animated placeholder shown when input is empty */}
            {realmName.length === 0 && (
              <div className="realm-hero-name-placeholder">
                <TypingAnimation
                  words={[placeholder]}
                  typeSpeed={80}
                  loop={false}
                  showCursor={false}
                  className="realm-hero-typing"
                />
              </div>
            )}
          </div>
        </h1>

        {/* Realm signature */}
        {realm && (
          <div className="realm-hero-signature">
            <span className="realm-hero-signature-label">REALM SIGNATURE</span>
            <div className="realm-hero-signature-stats">
              <div className="realm-hero-signature-stat">
                <span className="realm-hero-signature-value realm-hero-signature-hash">
                  {realm.terrain.seed.toString(16).padStart(8, '0').slice(0, 8)}
                </span>
                <span className="realm-hero-signature-stat-label">Seed</span>
              </div>
              <div className="realm-hero-signature-divider" />
              <div className="realm-hero-signature-stat">
                <div className="realm-hero-signature-sigil">
                  <SigilIcon name="hexcore" size={32} />
                </div>
                <span className="realm-hero-signature-stat-label">Sigil</span>
              </div>
              <div className="realm-hero-signature-divider" />
              <div className="realm-hero-signature-stat">
                <span className="realm-hero-signature-value realm-hero-signature-tier realm-hero-signature-tier--gold">
                  Gold
                </span>
                <span className="realm-hero-signature-stat-label">Tier</span>
              </div>
            </div>
          </div>
        )}

        {/* Enter prompt */}
        <div className="realm-hero-enter">
          <button
            type="button"
            className={`realm-hero-enter-btn ${canProceed ? "realm-hero-enter-btn--active" : ""}`}
            onClick={handleProceed}
            disabled={!canProceed}
          >
            <span className="realm-hero-enter-text">Compile thought into frontiers.</span>
            {canProceed && <div className="realm-hero-enter-pulse" />}
          </button>
        </div>
      </div>

      {/* Corner decorations */}
      <div className="realm-hero-corner realm-hero-corner--tl" />
      <div className="realm-hero-corner realm-hero-corner--tr" />
      <div className="realm-hero-corner realm-hero-corner--bl" />
      <div className="realm-hero-corner realm-hero-corner--br" />
    </div>
  );
}

export default RealmHeroOverlay;
