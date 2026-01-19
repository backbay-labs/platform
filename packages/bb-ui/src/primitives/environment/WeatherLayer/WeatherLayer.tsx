"use client";

import * as React from "react";
import { useReducedMotion } from "framer-motion";
import { cn } from "../../../lib/utils";
import { getPerformanceConfig } from "../shared/performance";
import type { WeatherLayerProps, Particle, WeatherConfig } from "./types";
import { WEATHER_CONFIGS } from "./types";
import { createParticle, updateParticle, getParticleCount } from "./particles";

// Particle renderer based on shape
interface ParticleRendererProps {
  particle: Particle;
  config: WeatherConfig;
}

const ParticleRenderer = React.memo(function ParticleRenderer({
  particle,
  config,
}: ParticleRendererProps) {
  const baseStyle: React.CSSProperties = {
    position: 'absolute',
    left: particle.x,
    top: particle.y,
    opacity: particle.opacity,
    transform: `rotate(${particle.rotation}deg)`,
    pointerEvents: 'none',
  };

  switch (config.shape) {
    case 'streak':
      return (
        <div
          style={{
            ...baseStyle,
            width: 1,
            height: particle.size * 8,
            background: `linear-gradient(to bottom, transparent, ${particle.color}, transparent)`,
          }}
        />
      );
    case 'glow':
      return (
        <div
          style={{
            ...baseStyle,
            width: particle.size,
            height: particle.size,
            borderRadius: '50%',
            backgroundColor: particle.color,
            boxShadow: `0 0 ${particle.size * 2}px ${particle.color}`,
          }}
        />
      );
    case 'leaf':
      return (
        <div
          style={{
            ...baseStyle,
            width: particle.size,
            height: particle.size * 0.6,
            borderRadius: '50% 0 50% 0',
            backgroundColor: particle.color,
          }}
        />
      );
    case 'petal':
      return (
        <div
          style={{
            ...baseStyle,
            width: particle.size,
            height: particle.size * 0.7,
            borderRadius: '50% 50% 50% 50%',
            backgroundColor: particle.color,
            transform: `rotate(${particle.rotation}deg) scale(1, 0.6)`,
          }}
        />
      );
    default: // circle
      return (
        <div
          style={{
            ...baseStyle,
            width: particle.size,
            height: particle.size,
            borderRadius: '50%',
            backgroundColor: particle.color,
          }}
        />
      );
  }
});

export function WeatherLayer({
  type,
  intensity = 0.5,
  wind = { x: 0, y: 0 },
  color,
  opacity = 1,
  blur = false,
  maxParticles: propMaxParticles,
  enabled = true,
  className,
  style,
}: WeatherLayerProps) {
  const reducedMotion = useReducedMotion();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [particles, setParticles] = React.useState<Particle[]>([]);
  const frameRef = React.useRef<number>(0);
  const lastTimeRef = React.useRef<number>(0);
  const particleIdRef = React.useRef<number>(0);

  const config = WEATHER_CONFIGS[type];
  const perfConfig = getPerformanceConfig();
  const maxParticles = propMaxParticles ?? perfConfig.maxParticles;

  // Don't render if disabled or reduced motion
  const shouldRender = enabled && !reducedMotion && perfConfig.tier !== 'minimal';

  // Animation loop
  React.useEffect(() => {
    if (!shouldRender || !containerRef.current) {
      setParticles([]);
      return;
    }

    const container = containerRef.current;
    const bounds = {
      width: container.offsetWidth,
      height: container.offsetHeight,
    };

    const particleCount = getParticleCount(type, intensity, maxParticles);

    // Initialize particles
    const initialParticles: Particle[] = [];
    for (let i = 0; i < particleCount; i++) {
      const p = createParticle(particleIdRef.current++, config, wind, bounds);
      // Spread particles initially across the viewport
      p.y = Math.random() * bounds.height;
      p.life = Math.random() * p.maxLife * 0.5;
      initialParticles.push(p);
    }
    setParticles(initialParticles);

    const animate = (time: number) => {
      if (!lastTimeRef.current) lastTimeRef.current = time;
      const deltaTime = Math.min(time - lastTimeRef.current, 50);
      lastTimeRef.current = time;

      setParticles(prev => {
        const updated: Particle[] = [];
        const currentBounds = {
          width: container.offsetWidth,
          height: container.offsetHeight,
        };

        for (const p of prev) {
          const newP = updateParticle(p, config, deltaTime);

          // Check if particle is still alive and in bounds
          if (
            newP.life < newP.maxLife &&
            newP.y > -50 &&
            newP.y < currentBounds.height + 50 &&
            newP.x > -50 &&
            newP.x < currentBounds.width + 50
          ) {
            updated.push(newP);
          }
        }

        // Spawn new particles to maintain count
        const targetCount = getParticleCount(type, intensity, maxParticles);
        while (updated.length < targetCount) {
          updated.push(createParticle(particleIdRef.current++, config, wind, currentBounds));
        }

        return updated;
      });

      frameRef.current = requestAnimationFrame(animate);
    };

    frameRef.current = requestAnimationFrame(animate);

    return () => {
      if (frameRef.current) {
        cancelAnimationFrame(frameRef.current);
      }
    };
  }, [shouldRender, type, intensity, wind.x, wind.y, maxParticles, config]);

  if (!shouldRender) {
    return null;
  }

  // Override particle colors if custom color provided
  const displayParticles = color
    ? particles.map(p => ({ ...p, color }))
    : particles;

  return (
    <div
      ref={containerRef}
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden",
        className
      )}
      style={{
        opacity,
        filter: blur ? 'blur(1px)' : undefined,
        ...style,
      }}
      aria-hidden="true"
    >
      {displayParticles.map(p => (
        <ParticleRenderer
          key={p.id}
          particle={p}
          config={config}
        />
      ))}
    </div>
  );
}
