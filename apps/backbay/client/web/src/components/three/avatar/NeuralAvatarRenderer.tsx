'use client';

import { Canvas, useFrame } from '@react-three/fiber';
import React, { useEffect, useRef, useState } from 'react';
import type { AvatarRendererProps } from '@backbay/bb-ui';
import type { Mesh } from 'three';
import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';

const TEXTURE_SIZE = 512;

interface NeuralAvatarSceneProps {
  renderFrame?: AvatarRendererProps['renderFrame'];
  stream?: MediaStream | null;
  isActive: boolean;
}

function NeuralAvatarScene({ renderFrame, stream, isActive }: NeuralAvatarSceneProps) {
  const meshRef = useRef<Mesh>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textureRef = useRef<CanvasTexture | null>(null);
  const [texture, setTexture] = useState<CanvasTexture | null>(null);

  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.width = TEXTURE_SIZE;
    canvas.height = TEXTURE_SIZE;
    canvasRef.current = canvas;

    const canvasTexture = new CanvasTexture(canvas);
    canvasTexture.colorSpace = SRGBColorSpace;
    canvasTexture.minFilter = LinearFilter;
    canvasTexture.magFilter = LinearFilter;
    canvasTexture.generateMipmaps = false;

    textureRef.current = canvasTexture;
    setTexture(canvasTexture);

    return () => {
      canvasTexture.dispose();
      textureRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!stream) {
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.srcObject = null;
      }
      videoRef.current = null;
      return;
    }

    const video = document.createElement('video');
    video.autoplay = true;
    video.playsInline = true;
    video.muted = true;
    video.srcObject = stream;
    videoRef.current = video;

    video.play().catch(() => {
      // Autoplay may require user gesture.
    });

    return () => {
      video.pause();
      video.srcObject = null;
      videoRef.current = null;
    };
  }, [stream]);

  useEffect(() => {
    if (!renderFrame?.image || !canvasRef.current || !textureRef.current) {
      return;
    }

    const img = new Image();
    img.onload = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;

      canvas.width = img.width || TEXTURE_SIZE;
      canvas.height = img.height || TEXTURE_SIZE;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      textureRef.current!.needsUpdate = true;
    };

    const contentType = renderFrame.contentType ?? 'image/jpeg';
    img.src = `data:${contentType};base64,${renderFrame.image}`;
  }, [renderFrame?.image, renderFrame?.contentType]);

  useFrame(() => {
    if (renderFrame?.image) {
      return;
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const activeTexture = textureRef.current;

    if (!video || video.readyState < 2 || !canvas || !ctx || !activeTexture) {
      return;
    }

    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth || TEXTURE_SIZE;
      canvas.height = video.videoHeight || TEXTURE_SIZE;
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    activeTexture.needsUpdate = true;
  });

  const ambientIntensity = isActive ? 0.5 : 0.35;

  return (
    <>
      <ambientLight intensity={ambientIntensity} />
      <mesh ref={meshRef} scale={1.7}>
        <planeGeometry args={[1.6, 1.6]} />
        <meshBasicMaterial
          map={texture ?? undefined}
          color={texture ? '#ffffff' : '#111111'}
        />
      </mesh>
    </>
  );
}

export const NeuralAvatarRenderer: React.FC<AvatarRendererProps> = (props) => {
  const { isActive = false, renderFrame, stream } = props;
  return (
    <Canvas
      camera={{
        position: [0, 0, 3.4],
        fov: 50,
        near: 0.1,
        far: 100,
      }}
      gl={{
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      }}
      style={{
        width: '100%',
        height: '100%',
        background: 'transparent',
      }}
    >
      <NeuralAvatarScene renderFrame={renderFrame} stream={stream ?? null} isActive={isActive} />
    </Canvas>
  );
};

export default NeuralAvatarRenderer;
