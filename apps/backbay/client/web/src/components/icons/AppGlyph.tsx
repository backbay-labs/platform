'use client';

import type { ReactElement } from 'react';
import type { AppIconName } from '@/types/iconography';
import type { GlyphProps } from './BackbayGlyphs';
import {
  AtlasGlyph,
  BaiaGlyph,
  BriefGlyph,
  CanonGlyph,
  CathedralGlyph,
  ConsoleGlyph,
  DossierGlyph,
  ExchangeGlyph,
  ForgeGlyph,
  GraphLensGlyph,
  LiveGlyph,
  MusicaeGlyph,
  NodesGlyph,
  NpcTvGlyph,
  OpsGlyph,
  PlayGlyph,
  PortfolioGlyph,
  ProvidenceGlyph,
  SigilGlyph,
  TerminalGlyph,
  VaultGlyph,
  VerifyGlyph,
} from './BackbayGlyphs';

const appGlyphMap: Record<AppIconName, (props: GlyphProps) => ReactElement> = {
  atlas: AtlasGlyph,
  baia: BaiaGlyph,
  brief: BriefGlyph,
  canon: CanonGlyph,
  cathedral: CathedralGlyph,
  console: ConsoleGlyph,
  dossier: DossierGlyph,
  exchange: ExchangeGlyph,
  forge: ForgeGlyph,
  graphlens: GraphLensGlyph,
  live: LiveGlyph,
  musicae: MusicaeGlyph,
  nodes: NodesGlyph,
  npctv: NpcTvGlyph,
  ops: OpsGlyph,
  play: PlayGlyph,
  portfolio: PortfolioGlyph,
  providence: ProvidenceGlyph,
  terminal: TerminalGlyph,
  vault: VaultGlyph,
  verify: VerifyGlyph,
};

interface AppGlyphProps extends GlyphProps {
  name: AppIconName;
}

export function AppGlyph({ name, ...props }: AppGlyphProps) {
  const Glyph = appGlyphMap[name] ?? SigilGlyph;
  return <Glyph {...props} />;
}
