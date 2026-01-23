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

export function SigilGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Sigil'}>
      <path d="M12 4l6 6-6 10-6-10z" />
    </GlyphBase>
  );
}

export function AutoClinicGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Auto Clinic'}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v8" />
      <path d="M8 12h8" />
    </GlyphBase>
  );
}

export function ProtocolsGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Protocols'}>
      <path d="M7 5v14" />
      <circle cx="7" cy="7" r="1.5" />
      <circle cx="7" cy="12" r="1.5" />
      <circle cx="7" cy="17" r="1.5" />
      <path d="M10 12h7" />
      <path d="M14.5 9.5l2.5 2.5-2.5 2.5" />
    </GlyphBase>
  );
}

export function ReceiptsGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Receipts'}>
      <rect x="6" y="4" width="12" height="16" rx="1" />
      <path d="M9 8h6" />
      <path d="M9 11h6" />
      <path d="M9 14h3" />
      <path d="M10 17l2 2 4-4" />
    </GlyphBase>
  );
}

export function SentinelGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Sentinel'}>
      <path d="M12 4l7 3v5c0 4.6-3.3 7.5-7 9-3.7-1.5-7-4.4-7-9V7z" />
      <path d="M8.5 11c1.2-1.6 5.8-1.6 7 0" />
      <path d="M8.5 13c1.2 1.6 5.8 1.6 7 0" />
      <circle cx="12" cy="12" r="1.5" />
    </GlyphBase>
  );
}

export function ConduitGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Conduit'}>
      <circle cx="7" cy="12" r="3" />
      <circle cx="17" cy="12" r="3" />
      <path d="M10 12h4" />
      <path d="M7 9v6" />
      <path d="M17 9v6" />
    </GlyphBase>
  );
}

export function CohortsGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Cohorts'}>
      <circle cx="12" cy="6" r="2" />
      <circle cx="6" cy="18" r="2" />
      <circle cx="18" cy="18" r="2" />
      <path d="M10.5 7.5L7.5 16" />
      <path d="M13.5 7.5L16.5 16" />
      <path d="M8 18h8" />
    </GlyphBase>
  );
}

export function RecoverForeverGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Recover Forever'}>
      <path d="M5.5 12c2.2-3 5.3-3 7.5 0 2.2 3 5.3 3 7.5 0" />
      <path d="M5.5 12c2.2 3 5.3 3 7.5 0 2.2-3 5.3-3 7.5 0" />
    </GlyphBase>
  );
}

export function DeploymentsGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Deployments'}>
      <rect x="5" y="15" width="14" height="5" rx="1" />
      <path d="M12 4v8" />
      <path d="M9 7l3-3 3 3" />
      <path d="M7 15h10" />
    </GlyphBase>
  );
}

export function DocsGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Docs'}>
      <rect x="6" y="4" width="12" height="16" rx="1" />
      <path d="M9 8h6" />
      <path d="M9 12h6" />
      <path d="M9 16h4" />
    </GlyphBase>
  );
}

export function ApiGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'API'}>
      <path d="M8 6H5v12h3" />
      <path d="M16 6h3v12h-3" />
      <circle cx="12" cy="12" r="2" />
    </GlyphBase>
  );
}

export function TutorialsGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'Tutorials'}>
      <circle cx="12" cy="12" r="8" />
      <path d="M10 9l6 3-6 3z" />
    </GlyphBase>
  );
}

export function AboutGlyph(props: GlyphProps) {
  return (
    <GlyphBase {...props} title={props.title ?? 'About'}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 11v5" />
      <circle cx="12" cy="7" r="1" />
    </GlyphBase>
  );
}
