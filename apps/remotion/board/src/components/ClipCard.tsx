import React from "react";
import type { ClipInfo } from "../types";
import { RenderButton } from "./RenderButton";
import { colors, cardStyle, buttonStyle, badgeStyle } from "./Layout";

// ── Preview constants ───────────────────────────────────────────────────────

const DURATION_MAP: Record<string, number> = {
  NewsSegment: 450,
  TutorialVideo: 900,
  ShowIntro: 300,
  ProductSpotlight: 900,
  PodcastClip: 900,
  DataReport: 1800,
};

const BADGE_COLORS: Record<string, string> = {
  NewsSegment: "#2563eb",
  TutorialVideo: "#7c3aed",
  ShowIntro: "#db2777",
  ProductSpotlight: "#059669",
  PodcastClip: "#d97706",
  DataReport: "#0891b2",
};

const ICONS: Record<string, string> = {
  NewsSegment: "\ud83d\udcf0",
  TutorialVideo: "\ud83c\udfac",
  ShowIntro: "\ud83c\udfec",
  ProductSpotlight: "\u2728",
  PodcastClip: "\ud83c\udfa4",
  DataReport: "\ud83d\udcca",
};

/** Extract a human-readable summary line from props */
function propsPreviewText(clip: ClipInfo): string {
  const p = clip.props as Record<string, unknown>;
  return (
    (p.headline as string) ??
    (p.title as string) ??
    (p.showName as string) ??
    (p.productName as string) ??
    (p.guestName as string) ??
    clip.file
  );
}

// ── ClipCard ────────────────────────────────────────────────────────────────

interface ClipCardProps {
  clip: ClipInfo;
  slug: string;
  onEdit: (clip: ClipInfo) => void;
  onDiff: (clip: ClipInfo) => void;
}

export const ClipCard: React.FC<ClipCardProps> = ({
  clip,
  slug,
  onEdit,
  onDiff,
}) => {
  const duration = DURATION_MAP[clip.compositionType] ?? 900;
  const badgeColor = BADGE_COLORS[clip.compositionType] ?? colors.accent;
  const icon = ICONS[clip.compositionType] ?? "\ud83c\udfac";
  const seconds = (duration / 30).toFixed(0);

  return (
    <div style={cardStyle}>
      {/* Preview thumbnail */}
      <div
        style={{
          width: "100%",
          aspectRatio: "16/9",
          background: `linear-gradient(135deg, ${badgeColor}22 0%, ${colors.bg} 100%)`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          borderBottom: `1px solid ${colors.border}`,
          padding: 16,
        }}
      >
        <span style={{ fontSize: 36 }}>{icon}</span>
        <span
          style={{
            fontSize: 13,
            color: colors.text,
            textAlign: "center",
            fontWeight: 500,
            lineHeight: 1.3,
            maxWidth: "90%",
            overflow: "hidden",
            textOverflow: "ellipsis",
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
          }}
        >
          {propsPreviewText(clip)}
        </span>
        <span style={{ fontSize: 11, color: colors.textMuted }}>
          {seconds}s @ 30fps
        </span>
      </div>

      {/* Info section */}
      <div style={{ padding: 12 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 8,
          }}
        >
          <span
            style={{
              fontSize: 13,
              color: colors.text,
              fontWeight: 500,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              maxWidth: 200,
            }}
            title={clip.file}
          >
            {clip.file}
          </span>
          <span
            style={{
              ...badgeStyle,
              background: `${badgeColor}22`,
              color: badgeColor,
              border: `1px solid ${badgeColor}44`,
            }}
          >
            {clip.compositionType}
          </span>
        </div>

        {/* Actions */}
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <button onClick={() => onEdit(clip)} style={buttonStyle}>
            Edit
          </button>
          <RenderButton
            slug={slug}
            file={clip.file}
            compositionType={clip.compositionType}
          />
          <button onClick={() => onDiff(clip)} style={buttonStyle}>
            Diff
          </button>
        </div>
      </div>
    </div>
  );
};
