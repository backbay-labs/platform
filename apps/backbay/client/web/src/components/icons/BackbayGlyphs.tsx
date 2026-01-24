'use client';

import type { CSSProperties, ReactNode } from 'react';

export interface GlyphProps {
  size?: number | string;
  color?: string;
  className?: string;
  style?: CSSProperties;
  title?: string;
}

interface GlyphBaseProps extends GlyphProps {
  children: ReactNode;
  viewBox?: string;
}

function GlyphBase({
  size = '1em',
  color,
  className,
  style,
  title,
  viewBox = '0 0 24 24',
  children,
}: GlyphBaseProps) {
  const sizeValue = typeof size === 'number' ? `${size}px` : size;
  const labelProps = title
    ? { role: 'img', 'aria-label': title }
    : { 'aria-hidden': true };

  return (
    <svg
      viewBox={viewBox}
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="square"
      strokeLinejoin="miter"
      className={className}
      style={{
        width: sizeValue,
        height: sizeValue,
        color: color,
        display: 'inline-block',
        verticalAlign: 'middle',
        flexShrink: 0,
        ...style,
      }}
      focusable="false"
      {...labelProps}
    >
      {children}
    </svg>
  );
}

export interface DualToneGlyphProps extends GlyphProps {
  highlight?: boolean;
}

export function VaultGlyph(props: DualToneGlyphProps) {
  const gold = props.color ?? '#d4a84b';
  const crimson = props.highlight ? '#e04040' : '#a03030';
  return (
    <GlyphBase {...props} color={gold} title={props.title ?? 'Vault'}>
      {/* Outer frame - gold */}
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3.6L20.4 12 12 20.4 3.6 12z" />
      {/* Inner center - crimson */}
      <circle cx="12" cy="12" r="3.4" stroke={crimson} />
      <path d="M12 9.1v5.8" stroke={crimson} />
      <path d="M9.1 12h5.8" stroke={crimson} />
    </GlyphBase>
  );
}

export function PurseGlyph(props: DualToneGlyphProps) {
  const gold = props.color ?? '#d4a84b';
  const crimson = props.highlight ? '#e04040' : '#a03030';
  return (
    <GlyphBase {...props} color={gold} title={props.title ?? 'Purse'}>
      {/* Outer frame - gold */}
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3.6L20.4 12 12 20.4 3.6 12z" />
      {/* Purse details - crimson */}
      <path d="M8.2 10.2c0-1.6 1.3-2.9 2.9-2.9h1.8c1.6 0 2.9 1.3 2.9 2.9" stroke={crimson} />
      <path d="M7.4 10.2h9.2l-1 6.6H8.4z" stroke={crimson} />
      <circle cx="12" cy="13.2" r="0.9" stroke={crimson} fill={crimson} />
    </GlyphBase>
  );
}

export function SigilGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Sigil'}>
      <path d="M12 4l6 6-6 10-6-10z" />
    </GlyphBase>
  );
}

export function DossierGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Dossier'}>
      <rect x="5" y="4" width="14" height="16" rx="1" />
      <path d="M9 4v16" />
      <path d="M11.5 8h4.5" />
      <path d="M11.5 12h4.5" />
    </GlyphBase>
  );
}

export function LedgerGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Ledger'}>
      <rect x="5" y="4" width="14" height="16" rx="1" />
      <path d="M9 4v16" />
      <path d="M6.5 8h2.5" />
      <path d="M6.5 12h2.5" />
    </GlyphBase>
  );
}

export function TerminalGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Terminal'}>
      <rect x="4" y="5" width="16" height="14" rx="1" className="term-frame" />
      <path d="M7 10l3 2-3 2" className="term-prompt" />
      <path d="M12 14h4" className="term-cursor" />
    </GlyphBase>
  );
}

export function MusicaeGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Musicae'}>
      <path d="M6 17v-6" />
      <path d="M10 17v-10" />
      <path d="M14 17v-8" />
      <path d="M18 17v-12" />
    </GlyphBase>
  );
}

export function GridGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Grid'}>
      <rect x="5" y="5" width="5" height="5" />
      <rect x="14" y="5" width="5" height="5" />
      <rect x="5" y="14" width="5" height="5" />
      <rect x="14" y="14" width="5" height="5" />
    </GlyphBase>
  );
}

export function RefreshGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Refresh'}>
      <path d="M6 12a6 6 0 0 1 10-4" />
      <path d="M16 4v4h-4" />
      <path d="M18 12a6 6 0 0 1-10 4" />
      <path d="M8 20v-4h4" />
    </GlyphBase>
  );
}

export function BriefGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Brief'}>
      <rect x="5" y="4" width="14" height="16" rx="1" />
      <path d="M8 9h8" />
      <path d="M8 13h6" />
    </GlyphBase>
  );
}

export function ExchangeGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Exchange'}>
      <path d="M6 8h10" />
      <path d="M14 6l2 2-2 2" />
      <path d="M18 16H8" />
      <path d="M10 14l-2 2 2 2" />
    </GlyphBase>
  );
}

export function PortfolioGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Portfolio'}>
      <rect x="5" y="12" width="4" height="7" />
      <rect x="10" y="9" width="4" height="10" />
      <rect x="15" y="6" width="4" height="13" />
    </GlyphBase>
  );
}

export function OpsGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Ops'}>
      <path d="M12 4l6 4v8l-6 4-6-4V8z" />
      <circle cx="12" cy="12" r="2.5" />
    </GlyphBase>
  );
}

export function VerifyGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Verify'}>
      <rect x="5" y="5" width="14" height="14" rx="1" />
      <path d="M8 12l3 3 5-6" />
    </GlyphBase>
  );
}

export function NodesGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Nodes'}>
      <circle cx="6" cy="12" r="2" />
      <circle cx="18" cy="7" r="2" />
      <circle cx="18" cy="17" r="2" />
      <path d="M8 12h7" />
      <path d="M16 8l-5 4" />
      <path d="M16 16l-5-4" />
    </GlyphBase>
  );
}

export function LiveGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Live'}>
      <circle cx="6" cy="12" r="1.5" />
      <path d="M9 9a4 4 0 0 1 0 6" />
      <path d="M13 6a7 7 0 0 1 0 12" />
    </GlyphBase>
  );
}

export function AtlasGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Atlas'}>
      <circle cx="12" cy="12" r="7" />
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </GlyphBase>
  );
}

export function PlayGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Play'}>
      <path d="M8 6l10 6-10 6z" className="play-outer" />
      <path d="M10 9l5 3-5 3z" fill="currentColor" stroke="none" className="play-inner" />
    </GlyphBase>
  );
}

export function CanonGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Canon'}>
      <path d="M7 5h8v10a3 3 0 0 1-3 3H7" />
      <path d="M7 5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2" />
    </GlyphBase>
  );
}

export function ForgeGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Forge'}>
      <path d="M6 12h12l-2 5H8z" />
      <path d="M9 12l3-4 3 4" />
      <path d="M10 7h4" />
    </GlyphBase>
  );
}

export function ProvidenceGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Providence'}>
      <path d="M12 4l6 2v5c0 4-3 7-6 9-3-2-6-5-6-9V6z" />
      <path d="M12 8v8" />
      <path d="M9 11h6" />
    </GlyphBase>
  );
}

export function BaiaGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Baia'}>
      <path d="M12 4l6 6-6 10-6-10z" className="sigil-diamond" />
      <path d="M6 10h12" className="sigil-bar" />
      <circle cx="12" cy="11" r="1.5" fill="currentColor" stroke="none" className="sigil-core" />
      <path d="M12 7v2" strokeWidth="1" className="sigil-rune sigil-rune-1" />
      <path d="M10 12l1.5-1" strokeWidth="0.8" className="sigil-rune sigil-rune-2" />
      <path d="M14 12l-1.5-1" strokeWidth="0.8" className="sigil-rune sigil-rune-3" />
    </GlyphBase>
  );
}

export function CouncilGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Council'}>
      <path d="M6 18v-7a6 6 0 0 1 12 0v7" />
      <path d="M9 18h6" />
      <path d="M12 7v6" />
      <path d="M10 9h4" />
    </GlyphBase>
  );
}

export function FolderGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Folder'}>
      <path d="M3 7h7l2 2h9v10H3z" />
      <path d="M3 7v12" />
    </GlyphBase>
  );
}

export function FileGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'File'}>
      <path d="M6 4h8l4 4v12H6z" />
      <path d="M14 4v4h4" />
    </GlyphBase>
  );
}

export function CathedralGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Cathedral'}>
      <circle cx="12" cy="12" r="7" />
      <path d="M12 7v10" />
      <path d="M9 12h6" />
      <path d="M12 5v2" />
    </GlyphBase>
  );
}

export function ConsoleGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Nexus'}>
      {/* Central hub */}
      <circle cx="12" cy="12" r="3" />
      {/* Orbital nodes */}
      <circle cx="6" cy="8" r="1.5" />
      <circle cx="18" cy="8" r="1.5" />
      <circle cx="6" cy="16" r="1.5" />
      <circle cx="18" cy="16" r="1.5" />
      {/* Connection lines */}
      <path d="M9.5 10.5L7 8.5" />
      <path d="M14.5 10.5L17 8.5" />
      <path d="M9.5 13.5L7 15.5" />
      <path d="M14.5 13.5L17 15.5" />
    </GlyphBase>
  );
}

export function GraphLensGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Graph Lens'}>
      <circle cx="12" cy="12" r="7" />
      <circle cx="7" cy="10" r="1.5" />
      <circle cx="17" cy="14" r="1.5" />
      <path d="M8.3 10.8l5.4 2.4" />
      <path d="M12 7v3" />
    </GlyphBase>
  );
}

export function NpcTvGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'npc.tv'}>
      {/* TV screen frame */}
      <rect x="4" y="6" width="16" height="11" rx="1" />
      {/* Screen inner */}
      <rect x="5.5" y="7.5" width="13" height="8" rx="0.5" strokeWidth="0.8" className="tv-screen" />
      {/* Broadcast signal waves */}
      <path d="M15 10a2 2 0 0 1 0 3" strokeWidth="1.2" className="tv-wave tv-wave-1" />
      <path d="M17 9a4 4 0 0 1 0 5" strokeWidth="1.2" className="tv-wave tv-wave-2" />
      {/* Live dot */}
      <circle cx="8" cy="11.5" r="1.2" fill="currentColor" stroke="none" className="tv-dot" />
      {/* Stand */}
      <path d="M9 17h6" />
      <path d="M12 17v2" />
    </GlyphBase>
  );
}

export function ChatGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Chat'}>
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      <circle cx="9" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="12" r="1" fill="currentColor" stroke="none" />
    </GlyphBase>
  );
}
