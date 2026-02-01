'use client';

import React from 'react';
import { ConsoleHtml } from './ConsoleHtml';
import { DripPlane } from './DripPlane';
import { FocusConstellation } from './FocusConstellation';
import { GlyphAvatar } from './GlyphAvatar';
import { TodayLensBand } from './TodayLensBand';
import type { GlyphConsole3DProps } from './types';

export const GlyphConsole3D: React.FC<GlyphConsole3DProps> = ({
  htmlPortal,
  todaySummary,
  constellationNodes,
  glyphState,
  isTyping,
  recentExchanges,
  onPromptSubmit,
  onNodeClick,
  onTodayClick,
}) => {
  return (
    <>
      <DripPlane intensity={isTyping ? 1.4 : 0.6} />
      <FocusConstellation nodes={constellationNodes} onNodeClick={onNodeClick} />
      <GlyphAvatar glyphState={glyphState} />
      <TodayLensBand todaySummary={todaySummary} onClick={onTodayClick} htmlPortal={htmlPortal} />
      <ConsoleHtml
        recentExchanges={recentExchanges}
        glyphState={glyphState}
        onSubmit={onPromptSubmit}
        htmlPortal={htmlPortal}
      />
    </>
  );
};
