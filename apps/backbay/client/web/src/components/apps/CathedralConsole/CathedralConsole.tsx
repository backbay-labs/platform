'use client';

import { Canvas } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { GlyphConsole3D } from '@/components/three/glyph-console/GlyphConsole3D';
import type { GlyphConsole3DProps } from '@/components/three/glyph-console/types';

const Container = styled.div`
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 560px;
  background: radial-gradient(circle at 20% 20%, rgba(212, 168, 75, 0.12), transparent 55%),
    radial-gradient(circle at 75% 15%, rgba(107, 140, 190, 0.12), transparent 45%),
    linear-gradient(160deg, #040405, #09080c 55%, #07060a 100%);
`;

const PortalHost = styled.div`
  position: absolute;
  inset: 0;
  z-index: 2;
`;

const RESPONSES = [
  'Your vow is heard. Speak the next step.',
  'I see the pattern. Begin with the smallest consecration.',
  'The path is clear: prune the leak, then advance.',
  'Hold focus. The cathedral waits.',
];

export function CathedralConsole({ id }: { id: string }) {
  const portalRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<number | null>(null);

  const [glyphState, setGlyphState] = useState<GlyphConsole3DProps['glyphState']>('idle');
  const [recentExchanges, setRecentExchanges] = useState<GlyphConsole3DProps['recentExchanges']>([
    { id: `${id}-init`, role: 'glyph', text: 'Enter the sanctum. Declare your charge.' },
  ]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const handlePromptSubmit = (text: string) => {
    setRecentExchanges((prev) => [...prev, { id: `${id}-${Date.now()}`, role: 'user', text }]);
    setGlyphState('thinking');

    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = window.setTimeout(() => {
      const response = RESPONSES[Math.floor(Math.random() * RESPONSES.length)];
      setRecentExchanges((prev) => [
        ...prev,
        { id: `${id}-reply-${Date.now()}`, role: 'glyph', text: response },
      ]);
      setGlyphState('responding');

      timeoutRef.current = window.setTimeout(() => {
        setGlyphState('idle');
      }, 1200);
    }, 900);
  };

  const todaySummary = useMemo(
    () => ({
      actIndex: 1,
      actCount: 4,
      nowLabel: 'Now: Consecration Protocol',
      nextLabel: 'Next: Mission Briefing',
      leakMinutesToday: 18,
      completedBlocks: 3,
      plannedBlocks: 6,
    }),
    []
  );

  const constellationNodes = useMemo<GlyphConsole3DProps['constellationNodes']>(
    () => [
      { id: 'mission', label: 'Mission', kind: 'mission', importance: 0.9, hasUnread: true },
      { id: 'vow', label: 'Vow', kind: 'broadcast', importance: 0.7 },
      { id: 'leak', label: 'Leak', kind: 'leak', importance: 0.6 },
      { id: 'comms', label: 'Comms', kind: 'comms', importance: 0.4 },
      { id: 'ritual', label: 'Ritual', kind: 'other', importance: 0.5 },
    ],
    []
  );

  const isTyping = glyphState === 'thinking';

  return (
    <Container>
      <Canvas camera={{ position: [0, 0.6, 6], fov: 38 }} dpr={[1, 2]}>
        <color attach="background" args={['#060607']} />
        <fog attach="fog" args={['#060607', 8, 30]} />
        <ambientLight intensity={0.35} />
        <pointLight position={[3, 3, 6]} intensity={0.7} color="#d4a84b" />
        <pointLight position={[-3, -2, -4]} intensity={0.4} color="#6b8cbe" />

        <GlyphConsole3D
          htmlPortal={portalRef}
          todaySummary={todaySummary}
          constellationNodes={constellationNodes}
          glyphState={glyphState}
          isTyping={isTyping}
          recentExchanges={recentExchanges}
          onPromptSubmit={handlePromptSubmit}
          onNodeClick={() => setGlyphState('listening')}
          onTodayClick={() => setGlyphState('responding')}
        />
      </Canvas>
      <PortalHost ref={portalRef} />
    </Container>
  );
}
