import type { Particle, WeatherConfig, WeatherType } from './types';
import { WEATHER_CONFIGS } from './types';

export function createParticle(
  id: number,
  config: WeatherConfig,
  wind: { x: number; y: number },
  bounds: { width: number; height: number }
): Particle {
  const [minSize, maxSize] = config.sizeRange;
  const [minOpacity, maxOpacity] = config.opacityRange;
  const [minSpeed, maxSpeed] = config.speedRange;

  const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
  let vx = wind.x * speed;
  let vy = wind.y * speed;

  switch (config.motionStyle) {
    case 'fall':
      vy = speed;
      vx = wind.x * 2 + (Math.random() - 0.5) * 0.5;
      break;
    case 'rise':
      vy = -speed;
      vx = wind.x + (Math.random() - 0.5) * 2;
      break;
    case 'drift':
      vy = speed * 0.3 * (Math.random() > 0.5 ? 1 : -1);
      vx = wind.x + (Math.random() - 0.5) * 2;
      break;
    case 'erratic':
      vy = (Math.random() - 0.3) * speed;
      vx = (Math.random() - 0.5) * speed * 2;
      break;
  }

  const maxLife = 100 + Math.random() * 200;
  const color = config.colors[Math.floor(Math.random() * config.colors.length)];

  return {
    id,
    x: Math.random() * bounds.width,
    y: config.motionStyle === 'rise' ? bounds.height + 20 : -20,
    size: minSize + Math.random() * (maxSize - minSize),
    opacity: minOpacity + Math.random() * (maxOpacity - minOpacity),
    rotation: Math.random() * 360,
    velocity: { x: vx, y: vy },
    life: 0,
    maxLife,
    color,
  };
}

export function updateParticle(
  particle: Particle,
  config: WeatherConfig,
  deltaTime: number
): Particle {
  const newLife = particle.life + deltaTime;
  const lifeRatio = newLife / particle.maxLife;

  // Fade in/out
  const [minOpacity, maxOpacity] = config.opacityRange;
  let opacity = minOpacity + Math.random() * (maxOpacity - minOpacity);
  if (lifeRatio < 0.1) {
    opacity *= lifeRatio / 0.1;
  } else if (lifeRatio > 0.8) {
    opacity *= (1 - lifeRatio) / 0.2;
  }

  // Add some drift variation
  let vx = particle.velocity.x;
  let vy = particle.velocity.y;

  if (config.motionStyle === 'drift') {
    vx += Math.sin(newLife * 0.02) * 0.1;
    vy += Math.cos(newLife * 0.015) * 0.05;
  }

  return {
    ...particle,
    x: particle.x + vx * deltaTime * 0.1,
    y: particle.y + vy * deltaTime * 0.1,
    rotation: particle.rotation + (config.shape === 'leaf' || config.shape === 'petal' ? deltaTime * 2 : 0),
    life: newLife,
    opacity,
  };
}

export function getParticleCount(
  type: WeatherType,
  intensity: number,
  maxParticles: number
): number {
  const config = WEATHER_CONFIGS[type];
  const desired = Math.floor(config.baseCount * intensity);
  return Math.min(desired, maxParticles);
}
