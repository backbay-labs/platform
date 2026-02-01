'use client';

import { useState, useEffect, useMemo } from 'react';
import { DesktopOSProvider, type ProcessDefinition as BBUIProcessDefinition } from '@backbay/bb-ui/desktop';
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
import { processRegistry } from '@/state/processRegistry';

/**
 * Adapt Backbay's processRegistry to bb-ui ProcessDefinition format.
 * This enables bb-ui's window management hooks while preserving Backbay's
 * custom process registry and window rendering.
 */
function useAdaptedProcessDefinitions(): BBUIProcessDefinition[] {
  return useMemo(() => {
    return Object.entries(processRegistry).map(([id, def]) => ({
      id,
      name: def.title,
      // bb-ui expects ReactNode | string for icon; pass the icon name as string
      icon: def.icon as string,
      // bb-ui expects a component that receives { windowId }; adapt from Backbay's { id }
      component: ({ windowId }: { windowId: string }) => {
        const Component = def.Component;
        return <Component id={windowId} />;
      },
      defaultSize: def.defaultSize,
      minSize: def.minSize,
      singleton: def.singleton,
      hideWindowTitlebar: def.hideWindowTitlebar,
    }));
  }, []);
}

function DesktopExperience() {
  useKeyboardShortcuts();
  const bbUIProcesses = useAdaptedProcessDefinitions();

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

      <DesktopOSProvider
        processes={bbUIProcesses}
        enableSnapZones={true}
        enableWindowGroups={true}
        enableAnimations={true}
      >
        <ShellController>
          <Desktop>
            <DesktopSurface />
            <WindowContainer />
            <Taskbar />
          </Desktop>
          <SigilCubeLayer />
        </ShellController>
      </DesktopOSProvider>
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
