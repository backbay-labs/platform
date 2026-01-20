'use client';

/**
 * MathScene - R3F wrapper for mathematical visualizations
 *
 * Provides consistent camera, lighting, and controls for all math viz components.
 * Handles WebGL context and fallbacks.
 */

import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
import { createContext, useContext, useState, Suspense, Component, type ReactNode } from 'react';
import styled from 'styled-components';

// Context for passing reducedMotion preference to children
interface MathSceneContextValue {
  reducedMotion: boolean;
}

export const MathSceneContext = createContext<MathSceneContextValue>({ reducedMotion: false });
export const useMathScene = () => useContext(MathSceneContext);

// Error boundary for WebGL/Canvas errors
interface ErrorBoundaryState {
  hasError: boolean;
  error: string | null;
}

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback: (error: string) => ReactNode;
}

class CanvasErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error: error.message || 'Failed to initialize WebGL' };
  }

  render() {
    if (this.state.hasError && this.state.error) {
      return this.props.fallback(this.state.error);
    }
    return this.props.children;
  }
}

interface MathSceneProps {
  children: ReactNode;
  /** Enable orbit controls for 3D manipulation */
  interactive?: boolean;
  /** Camera distance from origin */
  cameraDistance?: number;
  /** Show axis helper */
  showAxes?: boolean;
  /** Background color */
  background?: string;
  /** Reduce motion for accessibility */
  reducedMotion?: boolean;
  /** Height of the scene */
  height?: string | number;
}

const SceneContainer = styled.div<{ $height?: string | number }>`
  width: 100%;
  height: ${({ $height }) =>
    typeof $height === 'number' ? `${$height}px` : ($height || '400px')};
  position: relative;
  background: var(--bg-surface, #141414);
  border-radius: 4px;
  overflow: hidden;
`;

const LoadingOverlay = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-surface, #141414);
  color: var(--text-muted, #888);
  font-family: var(--font-mono);
  font-size: 12px;
`;

function MathSceneContent({
  children,
  interactive = true,
  cameraDistance = 5,
  showAxes = false,
}: Omit<MathSceneProps, 'height' | 'background' | 'reducedMotion'>) {
  return (
    <>
      <PerspectiveCamera
        makeDefault
        position={[cameraDistance * 0.7, cameraDistance * 0.5, cameraDistance]}
        fov={50}
      />
      {interactive && (
        <OrbitControls
          enablePan={true}
          enableZoom={true}
          enableRotate={true}
          minDistance={1}
          maxDistance={20}
        />
      )}
      <ambientLight intensity={0.4} />
      <directionalLight position={[10, 10, 5]} intensity={0.6} />
      <directionalLight position={[-10, -10, -5]} intensity={0.2} />
      {showAxes && <axesHelper args={[5]} />}
      {children}
    </>
  );
}

export function MathScene({
  children,
  interactive = true,
  cameraDistance = 5,
  showAxes = false,
  background = '#141414',
  reducedMotion = false,
  height = 400,
}: MathSceneProps) {
  const [isLoading, setIsLoading] = useState(true);

  const handleCreated = () => {
    setIsLoading(false);
  };

  return (
    <SceneContainer $height={height}>
      {isLoading && <LoadingOverlay>Initializing...</LoadingOverlay>}
      <CanvasErrorBoundary fallback={(error) => <LoadingOverlay>{error}</LoadingOverlay>}>
        <Canvas
          gl={{ antialias: true, alpha: false }}
          dpr={[1, 2]}
          style={{ background }}
          onCreated={handleCreated}
        >
          <Suspense fallback={null}>
            <MathSceneContext.Provider value={{ reducedMotion }}>
              <MathSceneContent
                interactive={interactive}
                cameraDistance={cameraDistance}
                showAxes={showAxes}
              >
                {children}
              </MathSceneContent>
            </MathSceneContext.Provider>
          </Suspense>
        </Canvas>
      </CanvasErrorBoundary>
    </SceneContainer>
  );
}

export default MathScene;
