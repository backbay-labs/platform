'use client';

import { useState, useEffect } from 'react';
import { Desktop } from '@/components/desktop/Desktop';
import { DesktopSurface } from '@/components/desktop/DesktopSurface';
import { WindowContainer } from '@/components/window/WindowContainer';
import { Taskbar } from '@/components/shell/Taskbar';
import { ShellController } from '@/components/shell/ShellController';
import { SigilCubeLayer } from '@/components/desktop/SigilCubeLayer';
import { MobileLanding } from '@/components/mobile/MobileLanding';
import { BootScreen } from '@/components/BootScreen';
import { BackbayCanvas } from '@/components/three/field';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { useKeyboardShortcuts } from '@/hooks/useKeyboard';

function DesktopExperience() {
  useKeyboardShortcuts();

  return (
    <>
      {/* Ambient 3D field - background layer */}
      <BackbayCanvas
        zIndex={-1}
        theme="cathedral"
        performanceLevel="medium"
        trackHover={true}
        trackClick={true}
      />

      <ShellController>
        <Desktop>
          <DesktopSurface />
          <WindowContainer />
          <Taskbar />
        </Desktop>
        <SigilCubeLayer />
      </ShellController>
    </>
  );
}

export default function HomePage() {
  const [mounted, setMounted] = useState(false);
  const [booted, setBooted] = useState(false);
  const isMobile = useIsMobile();

  useEffect(() => {
    setMounted(true);
  }, []);

  // Show nothing until hydrated
  if (!mounted) {
    return null;
  }

  // Show mobile landing on small screens
  if (isMobile) {
    return <MobileLanding />;
  }

  // Show boot screen on desktop
  if (!booted) {
    return <BootScreen onComplete={() => setBooted(true)} />;
  }

  return <DesktopExperience />;
}
