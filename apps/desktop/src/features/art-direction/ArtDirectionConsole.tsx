/**
 * ArtDirectionConsole - Theme and Moodboard Management Console
 *
 * Central hub for art direction:
 * - Theme selection and preview
 * - Moodboard management
 * - Style law overview
 * - Palette visualization
 */

import React, { useState, useCallback, useMemo } from "react";
import "./art-direction.css";

// Types
interface ColorSlot {
  hex: string;
  name: string;
  usage_min_pct?: number;
}

interface Palette {
  dominant: ColorSlot;
  secondary: ColorSlot;
  accent: ColorSlot;
  danger: ColorSlot;
  neutral: ColorSlot;
  temperature: "warm" | "neutral" | "cool";
}

interface StyleLaw {
  id: string;
  type: "always" | "never" | "prefer" | "avoid";
  rule: string;
  enforcement: "gate" | "prompt" | "review";
  severity: "hard" | "soft";
}

interface Material {
  id: string;
  category: string;
  description: string;
}

interface Theme {
  theme_id: string;
  name: string;
  tagline: string;
  palette: Palette;
  style_laws: StyleLaw[];
  materials: Material[];
  shape_language: {
    geometry_softness: number;
    ornamentation_level: number;
    symmetry_preference: number;
  };
}

interface MoodboardImage {
  id: string;
  url: string;
  role: "color" | "material" | "shape" | "lighting" | "mood";
  weight: number;
}

interface Moodboard {
  id: string;
  name: string;
  images: MoodboardImage[];
  locked: boolean;
  version?: string;
}

interface ArtDirectionConsoleProps {
  themes: Theme[];
  activeTheme: Theme | null;
  moodboard: Moodboard | null;
  onThemeSelect: (themeId: string) => void;
  onMoodboardUpdate: (moodboard: Moodboard) => void;
  onMoodboardLock: () => void;
  onMoodboardUnlock: () => void;
  onAddImage: (url: string, role: MoodboardImage["role"]) => void;
  onRemoveImage: (imageId: string) => void;
}

const ROLE_COLORS: Record<MoodboardImage["role"], string> = {
  color: "var(--accent-primary)",
  material: "var(--signal-success)",
  shape: "var(--signal-info)",
  lighting: "var(--signal-warning)",
  mood: "var(--evo-dna-helix)",
};

const LAW_TYPE_ICONS: Record<StyleLaw["type"], string> = {
  always: "✓",
  never: "✗",
  prefer: "◐",
  avoid: "◯",
};

function ColorSwatch({ color, label }: { color: ColorSlot; label: string }) {
  return (
    <div className="art-color-swatch">
      <div
        className="art-color-swatch__color"
        style={{ backgroundColor: color.hex }}
        title={color.hex}
      />
      <div className="art-color-swatch__info">
        <span className="art-color-swatch__label">{label}</span>
        <span className="art-color-swatch__name">{color.name}</span>
        <span className="art-color-swatch__hex">{color.hex}</span>
      </div>
    </div>
  );
}

function PalettePreview({ palette }: { palette: Palette }) {
  return (
    <div className="art-palette">
      <div className="art-palette__header">
        <h3 className="art-section-title">Color Palette</h3>
        <span className="art-temperature-badge" data-temp={palette.temperature}>
          {palette.temperature}
        </span>
      </div>
      <div className="art-palette__colors">
        <ColorSwatch color={palette.dominant} label="Dominant" />
        <ColorSwatch color={palette.secondary} label="Secondary" />
        <ColorSwatch color={palette.accent} label="Accent" />
        <ColorSwatch color={palette.danger} label="Danger" />
        <ColorSwatch color={palette.neutral} label="Neutral" />
      </div>
    </div>
  );
}

function StyleLawCard({ law }: { law: StyleLaw }) {
  return (
    <div
      className="art-law-card"
      data-type={law.type}
      data-severity={law.severity}
    >
      <div className="art-law-card__icon">{LAW_TYPE_ICONS[law.type]}</div>
      <div className="art-law-card__content">
        <div className="art-law-card__id">{law.id}</div>
        <div className="art-law-card__rule">{law.rule}</div>
        <div className="art-law-card__meta">
          <span className="art-law-badge" data-enforcement={law.enforcement}>
            {law.enforcement}
          </span>
          {law.severity === "hard" && (
            <span className="art-law-badge art-law-badge--hard">HARD</span>
          )}
        </div>
      </div>
    </div>
  );
}

function ThemeCard({
  theme,
  isActive,
  onSelect,
}: {
  theme: Theme;
  isActive: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      className={`art-theme-card ${isActive ? "art-theme-card--active" : ""}`}
      onClick={onSelect}
    >
      <div className="art-theme-card__palette">
        {[theme.palette.dominant, theme.palette.secondary, theme.palette.accent].map(
          (color, i) => (
            <div
              key={i}
              className="art-theme-card__color"
              style={{ backgroundColor: color.hex }}
            />
          )
        )}
      </div>
      <div className="art-theme-card__info">
        <div className="art-theme-card__name">{theme.name}</div>
        <div className="art-theme-card__tagline">{theme.tagline}</div>
      </div>
      {isActive && <div className="art-theme-card__indicator" />}
    </button>
  );
}

function MoodboardPanel({
  moodboard,
  onAddImage,
  onRemoveImage,
  onLock,
  onUnlock,
}: {
  moodboard: Moodboard | null;
  onAddImage: (url: string, role: MoodboardImage["role"]) => void;
  onRemoveImage: (imageId: string) => void;
  onLock: () => void;
  onUnlock: () => void;
}) {
  const [newImageUrl, setNewImageUrl] = useState("");
  const [newImageRole, setNewImageRole] = useState<MoodboardImage["role"]>("mood");

  const handleAdd = useCallback(() => {
    if (newImageUrl.trim()) {
      onAddImage(newImageUrl.trim(), newImageRole);
      setNewImageUrl("");
    }
  }, [newImageUrl, newImageRole, onAddImage]);

  if (!moodboard) {
    return (
      <div className="art-moodboard art-moodboard--empty">
        <div className="art-moodboard__placeholder">
          <span className="art-moodboard__icon">🎨</span>
          <span>No moodboard selected</span>
        </div>
      </div>
    );
  }

  return (
    <div className="art-moodboard">
      <div className="art-moodboard__header">
        <div className="art-moodboard__title">
          <h3 className="art-section-title">{moodboard.name}</h3>
          {moodboard.locked && (
            <span className="art-lock-badge">🔒 v{moodboard.version}</span>
          )}
        </div>
        <div className="art-moodboard__actions">
          {moodboard.locked ? (
            <button className="art-btn art-btn--secondary" onClick={onUnlock}>
              Unlock
            </button>
          ) : (
            <button className="art-btn art-btn--primary" onClick={onLock}>
              Lock Version
            </button>
          )}
        </div>
      </div>

      <div className="art-moodboard__grid">
        {moodboard.images.map((img) => (
          <div
            key={img.id}
            className="art-moodboard__image"
            style={{ borderColor: ROLE_COLORS[img.role] }}
          >
            <img src={img.url} alt={img.role} loading="lazy" />
            <div className="art-moodboard__image-overlay">
              <span className="art-role-badge" style={{ background: ROLE_COLORS[img.role] }}>
                {img.role}
              </span>
              {!moodboard.locked && (
                <button
                  className="art-moodboard__remove"
                  onClick={() => onRemoveImage(img.id)}
                >
                  ×
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {!moodboard.locked && (
        <div className="art-moodboard__add">
          <input
            type="text"
            className="art-input"
            placeholder="Image URL..."
            value={newImageUrl}
            onChange={(e) => setNewImageUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleAdd()}
          />
          <select
            className="art-select"
            value={newImageRole}
            onChange={(e) => setNewImageRole(e.target.value as MoodboardImage["role"])}
          >
            <option value="mood">Mood</option>
            <option value="color">Color</option>
            <option value="material">Material</option>
            <option value="shape">Shape</option>
            <option value="lighting">Lighting</option>
          </select>
          <button className="art-btn art-btn--primary" onClick={handleAdd}>
            Add
          </button>
        </div>
      )}
    </div>
  );
}

function ShapeLanguageDisplay({
  shapeLanguage,
}: {
  shapeLanguage: Theme["shape_language"];
}) {
  return (
    <div className="art-shape-language">
      <h3 className="art-section-title">Shape Language</h3>
      <div className="art-shape-language__meters">
        <div className="art-meter">
          <div className="art-meter__label">
            <span>Geometry</span>
            <span>{shapeLanguage.geometry_softness > 0.5 ? "Soft" : "Hard"}</span>
          </div>
          <div className="art-meter__bar">
            <div
              className="art-meter__fill"
              style={{ width: `${shapeLanguage.geometry_softness * 100}%` }}
            />
          </div>
        </div>
        <div className="art-meter">
          <div className="art-meter__label">
            <span>Ornamentation</span>
            <span>{shapeLanguage.ornamentation_level > 0.5 ? "Ornate" : "Minimal"}</span>
          </div>
          <div className="art-meter__bar">
            <div
              className="art-meter__fill"
              style={{ width: `${shapeLanguage.ornamentation_level * 100}%` }}
            />
          </div>
        </div>
        <div className="art-meter">
          <div className="art-meter__label">
            <span>Symmetry</span>
            <span>
              {shapeLanguage.symmetry_preference > 0.7
                ? "High"
                : shapeLanguage.symmetry_preference > 0.3
                ? "Moderate"
                : "Low"}
            </span>
          </div>
          <div className="art-meter__bar">
            <div
              className="art-meter__fill"
              style={{ width: `${shapeLanguage.symmetry_preference * 100}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ArtDirectionConsole({
  themes,
  activeTheme,
  moodboard,
  onThemeSelect,
  onMoodboardUpdate: _onMoodboardUpdate,
  onMoodboardLock,
  onMoodboardUnlock,
  onAddImage,
  onRemoveImage,
}: ArtDirectionConsoleProps) {
  const [activeTab, setActiveTab] = useState<"theme" | "moodboard" | "laws">("theme");

  const hardLaws = useMemo(
    () => activeTheme?.style_laws.filter((l) => l.severity === "hard") ?? [],
    [activeTheme]
  );

  const softLaws = useMemo(
    () => activeTheme?.style_laws.filter((l) => l.severity === "soft") ?? [],
    [activeTheme]
  );

  return (
    <div className="art-console">
      {/* Header */}
      <div className="art-console__header">
        <h2 className="art-console__title">Art Direction</h2>
        {activeTheme && (
          <div className="art-console__active-theme">
            <span className="art-console__theme-name">{activeTheme.name}</span>
          </div>
        )}
      </div>

      {/* Tab Navigation */}
      <div className="art-console__tabs">
        <button
          className={`art-tab ${activeTab === "theme" ? "art-tab--active" : ""}`}
          onClick={() => setActiveTab("theme")}
        >
          Theme
        </button>
        <button
          className={`art-tab ${activeTab === "moodboard" ? "art-tab--active" : ""}`}
          onClick={() => setActiveTab("moodboard")}
        >
          Moodboard
        </button>
        <button
          className={`art-tab ${activeTab === "laws" ? "art-tab--active" : ""}`}
          onClick={() => setActiveTab("laws")}
        >
          Style Laws
          {hardLaws.length > 0 && (
            <span className="art-tab__badge">{hardLaws.length}</span>
          )}
        </button>
      </div>

      {/* Tab Content */}
      <div className="art-console__content">
        {activeTab === "theme" && (
          <div className="art-console__theme-panel">
            {/* Theme Selection */}
            <div className="art-theme-selector">
              <h3 className="art-section-title">Available Themes</h3>
              <div className="art-theme-selector__list">
                {themes.map((theme) => (
                  <ThemeCard
                    key={theme.theme_id}
                    theme={theme}
                    isActive={activeTheme?.theme_id === theme.theme_id}
                    onSelect={() => onThemeSelect(theme.theme_id)}
                  />
                ))}
              </div>
            </div>

            {/* Active Theme Details */}
            {activeTheme && (
              <div className="art-theme-details">
                <PalettePreview palette={activeTheme.palette} />
                <ShapeLanguageDisplay shapeLanguage={activeTheme.shape_language} />

                {/* Materials Preview */}
                <div className="art-materials">
                  <h3 className="art-section-title">
                    Canonical Materials ({activeTheme.materials.length})
                  </h3>
                  <div className="art-materials__list">
                    {activeTheme.materials.slice(0, 6).map((mat) => (
                      <div key={mat.id} className="art-material-chip">
                        <span className="art-material-chip__category">{mat.category}</span>
                        <span className="art-material-chip__name">{mat.id}</span>
                      </div>
                    ))}
                    {activeTheme.materials.length > 6 && (
                      <div className="art-material-chip art-material-chip--more">
                        +{activeTheme.materials.length - 6} more
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "moodboard" && (
          <MoodboardPanel
            moodboard={moodboard}
            onAddImage={onAddImage}
            onRemoveImage={onRemoveImage}
            onLock={onMoodboardLock}
            onUnlock={onMoodboardUnlock}
          />
        )}

        {activeTab === "laws" && activeTheme && (
          <div className="art-laws-panel">
            {hardLaws.length > 0 && (
              <div className="art-laws-section">
                <h3 className="art-section-title art-section-title--hard">
                  Hard Laws (Gate Enforced)
                </h3>
                <div className="art-laws-list">
                  {hardLaws.map((law) => (
                    <StyleLawCard key={law.id} law={law} />
                  ))}
                </div>
              </div>
            )}

            {softLaws.length > 0 && (
              <div className="art-laws-section">
                <h3 className="art-section-title">Soft Laws (Warnings)</h3>
                <div className="art-laws-list">
                  {softLaws.map((law) => (
                    <StyleLawCard key={law.id} law={law} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default ArtDirectionConsole;
