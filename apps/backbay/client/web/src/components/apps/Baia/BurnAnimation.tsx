'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import styled, { keyframes, css } from 'styled-components';
import type { SigilGeometry, SigilPalette } from '@/lib/sigil/types';
import { PALETTE_COLORS } from '@/lib/sigil/types';

interface BurnAnimationProps {
  geometry: SigilGeometry;
  palette: SigilPalette;
  onComplete: () => void;
  onOrbExit: (position: { x: number; y: number }) => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  size: number;
  alpha: number;
  color: string;
  delay: number;
  phase: 'waiting' | 'burning' | 'spiraling' | 'coalescing' | 'done';
  angle: number;
  distance: number;
  spiralSpeed: number;
}

const pulseGlow = keyframes`
  0%, 100% {
    box-shadow: 0 0 20px var(--glow-color), 0 0 40px var(--glow-color), 0 0 60px var(--glow-color);
    transform: translate(-50%, -50%) scale(1);
  }
  50% {
    box-shadow: 0 0 30px var(--glow-color), 0 0 60px var(--glow-color), 0 0 90px var(--glow-color);
    transform: translate(-50%, -50%) scale(1.1);
  }
`;

const flyOut = keyframes`
  0% {
    transform: translate(-50%, -50%) scale(1);
    opacity: 1;
  }
  50% {
    transform: translate(-50%, -150%) scale(0.8);
    opacity: 1;
  }
  100% {
    transform: translate(-50%, -300%) scale(0.3);
    opacity: 0;
  }
`;

const Container = styled.div`
  position: absolute;
  inset: 0;
  z-index: 100;
  pointer-events: none;
`;

const Canvas = styled.canvas`
  width: 100%;
  height: 100%;
`;

const Orb = styled.div<{
  $visible: boolean;
  $glowColor: string;
  $flying: boolean;
}>`
  --glow-color: ${props => props.$glowColor};
  position: absolute;
  left: 50%;
  top: 50%;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: radial-gradient(circle at 30% 30%, white, ${props => props.$glowColor});
  opacity: ${props => props.$visible ? 1 : 0};
  transition: opacity 0.3s ease;
  animation: ${props => props.$flying ? flyOut : pulseGlow} ${props => props.$flying ? '0.8s' : '1s'} ease-${props => props.$flying ? 'in' : 'in-out'} ${props => props.$flying ? 'forwards' : 'infinite'};
`;

// Animation phases and durations (ms)
const PHASE_DURATIONS = {
  burn: 1200,      // Paths dissolve into particles
  spiral: 1000,    // Particles spiral toward center
  coalesce: 600,   // Particles compress into orb
  pulse: 800,      // Orb pulses
  flyOut: 800,     // Orb exits
};

export function BurnAnimation({
  geometry,
  palette,
  onComplete,
  onOrbExit,
}: BurnAnimationProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const animationRef = useRef<number>(0);
  const startTimeRef = useRef<number>(0);
  const [phase, setPhase] = useState<'burn' | 'spiral' | 'coalesce' | 'orb' | 'flyOut' | 'done'>('burn');
  const [orbVisible, setOrbVisible] = useState(false);
  const [orbFlying, setOrbFlying] = useState(false);

  const colors = PALETTE_COLORS[palette];

  // Initialize particles from geometry
  const initParticles = useCallback(() => {
    const particles: Particle[] = [];
    const { paths, nodes, bounds } = geometry;

    // Sample points along each path
    paths.forEach((path, pathIndex) => {
      const pathEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      pathEl.setAttribute('d', path.d);

      const length = pathEl.getTotalLength();
      const numPoints = Math.max(10, Math.floor(length / 3));

      for (let i = 0; i < numPoints; i++) {
        const point = pathEl.getPointAtLength((i / numPoints) * length);
        const delay = pathIndex * 50 + Math.random() * 100;

        particles.push({
          x: point.x,
          y: point.y,
          vx: (Math.random() - 0.5) * 2,
          vy: (Math.random() - 0.5) * 2,
          targetX: 0,
          targetY: 0,
          size: 2 + Math.random() * 2,
          alpha: 1,
          color: path.type === 'glyph' ? colors.primary : colors.secondary,
          delay,
          phase: 'waiting',
          angle: Math.atan2(point.y, point.x),
          distance: Math.sqrt(point.x * point.x + point.y * point.y),
          spiralSpeed: 0.02 + Math.random() * 0.02,
        });
      }
    });

    // Add particles for nodes
    nodes.forEach((node, nodeIndex) => {
      const numParticles = Math.floor(node.radius * 3);
      for (let i = 0; i < numParticles; i++) {
        const angle = (Math.PI * 2 / numParticles) * i;
        const r = Math.random() * node.radius;

        particles.push({
          x: node.position.x + Math.cos(angle) * r,
          y: node.position.y + Math.sin(angle) * r,
          vx: (Math.random() - 0.5) * 3,
          vy: (Math.random() - 0.5) * 3,
          targetX: 0,
          targetY: 0,
          size: 3 + Math.random() * 2,
          alpha: 1,
          color: colors.primary,
          delay: 200 + nodeIndex * 30 + Math.random() * 50,
          phase: 'waiting',
          angle: Math.atan2(node.position.y, node.position.x),
          distance: Math.sqrt(node.position.x ** 2 + node.position.y ** 2),
          spiralSpeed: 0.03 + Math.random() * 0.02,
        });
      }
    });

    return particles;
  }, [geometry, colors]);

  // Animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas size
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * window.devicePixelRatio;
    canvas.height = rect.height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

    // Center offset
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const scale = Math.min(rect.width, rect.height) / geometry.bounds.width * 0.7;

    // Initialize particles
    particlesRef.current = initParticles();
    startTimeRef.current = performance.now();

    let currentPhase = 'burn';
    let phaseStartTime = startTimeRef.current;

    const animate = (time: number) => {
      const elapsed = time - startTimeRef.current;
      const phaseElapsed = time - phaseStartTime;

      ctx.clearRect(0, 0, rect.width, rect.height);

      // Phase transitions
      if (currentPhase === 'burn' && phaseElapsed > PHASE_DURATIONS.burn) {
        currentPhase = 'spiral';
        phaseStartTime = time;
        setPhase('spiral');
      } else if (currentPhase === 'spiral' && phaseElapsed > PHASE_DURATIONS.spiral) {
        currentPhase = 'coalesce';
        phaseStartTime = time;
        setPhase('coalesce');
      } else if (currentPhase === 'coalesce' && phaseElapsed > PHASE_DURATIONS.coalesce) {
        currentPhase = 'orb';
        phaseStartTime = time;
        setPhase('orb');
        setOrbVisible(true);
      } else if (currentPhase === 'orb' && phaseElapsed > PHASE_DURATIONS.pulse) {
        currentPhase = 'flyOut';
        phaseStartTime = time;
        setPhase('flyOut');
        setOrbFlying(true);
        onOrbExit({ x: centerX, y: centerY });
      } else if (currentPhase === 'flyOut' && phaseElapsed > PHASE_DURATIONS.flyOut) {
        setPhase('done');
        onComplete();
        return;
      }

      // Update and draw particles
      let activeParticles = 0;

      particlesRef.current.forEach((p) => {
        const particleElapsed = elapsed - p.delay;

        if (particleElapsed < 0) {
          // Still waiting - draw at original position with slight flicker
          ctx.beginPath();
          ctx.arc(
            centerX + p.x * scale,
            centerY + p.y * scale,
            p.size,
            0,
            Math.PI * 2
          );
          ctx.fillStyle = p.color;
          ctx.globalAlpha = 0.8 + Math.sin(time * 0.01) * 0.2;
          ctx.fill();
          activeParticles++;
          return;
        }

        if (currentPhase === 'burn' || p.phase === 'waiting') {
          p.phase = 'burning';
        }

        if (p.phase === 'burning') {
          // Chaotic burning movement
          const burnProgress = Math.min(1, particleElapsed / 400);

          p.x += p.vx * (1 + burnProgress);
          p.y += p.vy * (1 + burnProgress);
          p.vx += (Math.random() - 0.5) * 0.5;
          p.vy += (Math.random() - 0.5) * 0.5;
          p.alpha = 1 - burnProgress * 0.3;

          // Glow effect
          const glowSize = p.size * (1 + burnProgress * 2);

          ctx.beginPath();
          ctx.arc(
            centerX + p.x * scale,
            centerY + p.y * scale,
            glowSize * 2,
            0,
            Math.PI * 2
          );
          const gradient = ctx.createRadialGradient(
            centerX + p.x * scale,
            centerY + p.y * scale,
            0,
            centerX + p.x * scale,
            centerY + p.y * scale,
            glowSize * 2
          );
          gradient.addColorStop(0, p.color + '88');
          gradient.addColorStop(1, p.color + '00');
          ctx.fillStyle = gradient;
          ctx.fill();

          if (currentPhase === 'spiral') {
            p.phase = 'spiraling';
          }
          activeParticles++;
        }

        if (p.phase === 'spiraling') {
          // Spiral toward center
          p.angle += p.spiralSpeed;
          p.distance *= 0.97;

          p.x = Math.cos(p.angle) * p.distance;
          p.y = Math.sin(p.angle) * p.distance;

          if (currentPhase === 'coalesce') {
            p.phase = 'coalescing';
          }
          activeParticles++;
        }

        if (p.phase === 'coalescing') {
          // Compress to center
          const coalesceProgress = phaseElapsed / PHASE_DURATIONS.coalesce;
          p.x *= 0.9;
          p.y *= 0.9;
          p.alpha = 1 - coalesceProgress;
          p.size *= 0.95;

          if (p.alpha < 0.05 || currentPhase === 'orb') {
            p.phase = 'done';
            return;
          }
          activeParticles++;
        }

        // Draw particle
        if (p.phase !== 'done' && p.alpha > 0) {
          ctx.beginPath();
          ctx.arc(
            centerX + p.x * scale,
            centerY + p.y * scale,
            p.size,
            0,
            Math.PI * 2
          );
          ctx.fillStyle = p.color;
          ctx.globalAlpha = p.alpha;
          ctx.fill();
        }
      });

      ctx.globalAlpha = 1;

      if (currentPhase !== 'done') {
        animationRef.current = requestAnimationFrame(animate);
      }
    };

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [geometry, colors, initParticles, onComplete, onOrbExit]);

  return (
    <Container>
      <Canvas ref={canvasRef} />
      <Orb
        $visible={orbVisible}
        $glowColor={colors.primary}
        $flying={orbFlying}
      />
    </Container>
  );
}
