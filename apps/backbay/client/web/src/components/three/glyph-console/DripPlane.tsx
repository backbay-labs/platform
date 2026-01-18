'use client';

import { useFrame } from '@react-three/fiber';
import React, { useRef } from 'react';
import * as THREE from 'three';

interface DripPlaneProps {
  intensity: number;
}

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = `
  uniform float uTime;
  uniform float uIntensity;

  uniform vec3 uBaseColor;
  uniform vec3 uVeinColor;

  varying vec2 vUv;

  float random(vec2 st) {
    return fract(sin(dot(st.xy, vec2(12.9898,78.233))) * 43758.5453123);
  }

  float noise(vec2 st) {
    vec2 i = floor(st);
    vec2 f = fract(st);
    float a = random(i);
    float b = random(i + vec2(1.0, 0.0));
    float c = random(i + vec2(0.0, 1.0));
    float d = random(i + vec2(1.0, 1.0));
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(a, b, u.x) + (c - a)* u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
  }

  float smax(float a, float b, float k) {
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(a, b, h) + k * h * (1.0 - h);
  }

  void main() {
    float x = vUv.x - 0.5;
    float y = vUv.y;

    float bandNoise = noise(vec2(x * 6.0, uTime * 0.3));
    float bandThickness = 0.1 + 0.05 * uIntensity;
    float distFromTop = 1.0 - y;
    float bandField = smoothstep(bandThickness + 0.05, bandThickness, distFromTop + bandNoise * 0.03);

    float numDrips = 10.0;
    float xCol = x * numDrips;
    float colId = floor(xCol);
    float xRel = fract(xCol) - 0.5;

    float colHash = random(vec2(colId, 42.0));

    float dripThreshold = 0.7 - 0.4 * uIntensity;
    float hasDrip = step(dripThreshold, colHash);

    float dripCycle = sin(uTime * (0.5 + colHash) + colHash * 10.0);
    float maxLen = 0.3 + 0.6 * uIntensity;
    float currentLen = maxLen * (0.6 + 0.4 * dripCycle);

    float dripWidth = 0.25 * (y + 0.2);
    float xDripShape = smoothstep(dripWidth, dripWidth - 0.1, abs(xRel));

    float yDripShape = smoothstep(1.0 - currentLen - 0.1, 1.0 - currentLen, y);

    float dripField = xDripShape * yDripShape * hasDrip;

    vec2 poolPos = vec2(x, y * 1.5);
    float poolDistort = noise(vec2(x * 3.0, uTime * 0.2));
    float poolRadius = 0.15 * uIntensity;
    float poolField = smoothstep(poolRadius, poolRadius - 0.1, length(poolPos) + poolDistort * 0.05);

    float liquid = smax(bandField, dripField, 0.15);
    liquid = smax(liquid, poolField, 0.2);

    float hMask = smoothstep(0.45, 0.35, abs(x));
    liquid *= hMask;

    vec2 veinUv = vUv * vec2(3.0, 5.0) + vec2(0.0, uTime * 0.15);
    float veinNoise = noise(veinUv);
    float veins = smoothstep(0.45, 0.75, veinNoise);

    float veinBright = 0.5 + 1.0 * uIntensity;

    vec3 col = uBaseColor;
    col += uVeinColor * veins * veinBright * liquid;

    float coreGlow = smoothstep(0.8, 1.0, liquid);
    col += uVeinColor * coreGlow * 0.8;

    float sparkleNoise = random(vUv * 80.0 + floor(uTime * 2.0));
    float sparkle = step(0.985, sparkleNoise) * liquid;
    col += vec3(1.0, 1.0, 1.0) * sparkle;

    float alpha = smoothstep(0.05, 0.2, liquid);
    alpha *= 0.95;

    gl_FragColor = vec4(col, alpha);
  }
`;

export const DripPlane: React.FC<DripPlaneProps> = ({ intensity }) => {
  const materialRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useRef({
    uTime: { value: 0 },
    uIntensity: { value: intensity },
    uBaseColor: { value: new THREE.Color('#140d07') },
    uVeinColor: { value: new THREE.Color('#d4a84b') },
  });

  useFrame((state) => {
    if (!materialRef.current) return;
    materialRef.current.uniforms.uTime.value = state.clock.elapsedTime;
    materialRef.current.uniforms.uIntensity.value = THREE.MathUtils.lerp(
      materialRef.current.uniforms.uIntensity.value,
      intensity,
      0.05
    );
  });

  return (
    <mesh position={[0, -2.0, -0.5]} rotation={[-Math.PI / 3, 0, 0]}>
      <planeGeometry args={[10, 6, 32, 32]} />
      <shaderMaterial
        ref={materialRef}
        transparent
        blending={THREE.NormalBlending}
        depthWrite={false}
        uniforms={uniforms.current}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
};
