'use client';

import { useState, useEffect } from 'react';
import { Desktop } from '@/components/desktop/Desktop';
import { IconGrid } from '@/components/desktop/IconGrid';
import { WindowContainer } from '@/components/window/WindowContainer';
import { Taskbar } from '@/components/shell/Taskbar';
import { MobileLanding } from '@/components/mobile/MobileLanding';
import { BootScreen } from '@/components/BootScreen';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { useKeyboardShortcuts } from '@/hooks/useKeyboard';

function DesktopExperience() {
  useKeyboardShortcuts();

  return (
    <Desktop>
      <IconGrid />
      <WindowContainer />
      <Taskbar />
    </Desktop>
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
