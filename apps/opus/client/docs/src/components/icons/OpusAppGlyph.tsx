'use client';

import type { ReactElement } from 'react';
import type { GlyphProps } from './OpusGlyphs';
import {
  AboutGlyph,
  ApiGlyph,
  AutoClinicGlyph,
  CohortsGlyph,
  ConduitGlyph,
  DeploymentsGlyph,
  DocsGlyph,
  ProtocolsGlyph,
  ReceiptsGlyph,
  RecoverForeverGlyph,
  SentinelGlyph,
  SigilGlyph,
  TutorialsGlyph,
} from './OpusGlyphs';

export type OpusIconName =
  | 'auto-clinic'
  | 'protocols'
  | 'receipts'
  | 'sentinel'
  | 'conduit'
  | 'cohorts'
  | 'recover-forever'
  | 'deployments'
  | 'docs'
  | 'api'
  | 'tutorials'
  | 'about';

const glyphMap: Record<OpusIconName, (props: GlyphProps) => ReactElement> = {
  'auto-clinic': AutoClinicGlyph,
  protocols: ProtocolsGlyph,
  receipts: ReceiptsGlyph,
  sentinel: SentinelGlyph,
  conduit: ConduitGlyph,
  cohorts: CohortsGlyph,
  'recover-forever': RecoverForeverGlyph,
  deployments: DeploymentsGlyph,
  docs: DocsGlyph,
  api: ApiGlyph,
  tutorials: TutorialsGlyph,
  about: AboutGlyph,
};

export const OPUS_ICON_COLORS: Record<OpusIconName, string> = {
  'auto-clinic': 'var(--accent)',
  protocols: 'var(--accent-bright)',
  receipts: 'var(--clinical)',
  sentinel: 'var(--status-warning)',
  conduit: 'var(--status-healthy)',
  cohorts: 'var(--accent-dim)',
  'recover-forever': 'var(--accent-bright)',
  deployments: 'var(--accent)',
  docs: 'var(--text-base)',
  api: 'var(--text-dim)',
  tutorials: 'var(--clinical)',
  about: 'var(--clinical-dim)',
};

interface OpusAppGlyphProps extends GlyphProps {
  name: OpusIconName;
  color?: string;
}

export function OpusAppGlyph({ name, color, ...props }: OpusAppGlyphProps) {
  const Glyph = glyphMap[name] ?? SigilGlyph;
  const tone = color ?? OPUS_ICON_COLORS[name];
  return <Glyph {...props} color={tone} />;
}
