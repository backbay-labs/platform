'use client';

import { Canvas, useFrame } from '@react-three/fiber';
import Delaunator from 'delaunator';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AvatarRendererProps } from '@backbay/bb-ui';
import type { Mesh } from 'three';
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Euler,
  LinearFilter,
  Matrix4,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three';

type FaceLandmarker = import('@mediapipe/tasks-vision').FaceLandmarker;

const VISION_WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.17/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-assets/face_landmarker.task';

const TEXTURE_SIZE = 512;
const DETECT_INTERVAL_MS = 1000 / 30;
const ROTATION_LERP = 0.18;
const DEPTH_SCALE = 1.8;
const POSITION_SMOOTHING = 0.45;
const NORMALS_EVERY_N_FRAMES = 6;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function useFaceLandmarker(enabled: boolean) {
  const landmarkerRef = useRef<FaceLandmarker | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!enabled || landmarkerRef.current) {
      return;
    }

    let cancelled = false;

    const init = async () => {
      const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
      const vision = await FilesetResolver.forVisionTasks(VISION_WASM_URL);

      let landmarker: FaceLandmarker;

      try {
        landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: true,
        });
      } catch (err) {
        console.warn('GPU delegate failed, falling back to CPU', err);
        landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numFaces: 1,
          outputFaceBlendshapes: false,
          outputFacialTransformationMatrixes: true,
        });
      }

      if (cancelled) {
        landmarker.close();
        return;
      }

      landmarkerRef.current = landmarker;
      setReady(true);
    };

    init().catch((err) => {
      console.error('Failed to initialize FaceLandmarker', err);
    });

    return () => {
      cancelled = true;
      if (landmarkerRef.current) {
        landmarkerRef.current.close();
        landmarkerRef.current = null;
        setReady(false);
      }
    };
  }, [enabled]);

  return { landmarkerRef, ready };
}

interface FaceTextureSceneProps {
  stream: MediaStream | null;
  isActive: boolean;
  headPose?: [number, number, number];
}

function FaceTextureScene({ stream, isActive, headPose }: FaceTextureSceneProps) {
  const meshRef = useRef<Mesh>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textureRef = useRef<CanvasTexture | null>(null);
  const lastDetectRef = useRef(0);
  const geometryRef = useRef<BufferGeometry>(new BufferGeometry());
  const positionsRef = useRef<Float32Array | null>(null);
  const uvsRef = useRef<Float32Array | null>(null);
  const hasGeometryRef = useRef(false);
  const frameCounterRef = useRef(0);

  const { landmarkerRef, ready } = useFaceLandmarker(Boolean(stream));

  const matrix = useMemo(() => new Matrix4(), []);
  const tempPos = useMemo(() => new Vector3(), []);
  const tempScale = useMemo(() => new Vector3(), []);
  const targetQuat = useMemo(() => new Quaternion(), []);
  const currentQuat = useMemo(() => new Quaternion(), []);
  const tempEuler = useMemo(() => new Euler(), []);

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
      // Ignore autoplay errors, user gesture will resume in most browsers.
    });

    return () => {
      video.pause();
      video.srcObject = null;
      videoRef.current = null;
    };
  }, [stream]);

  useFrame(() => {
    const landmarker = landmarkerRef.current;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const mesh = meshRef.current;
    const activeTexture = textureRef.current;
    const geometry = geometryRef.current;

    if (!mesh || !activeTexture || !canvas || !ctx) {
      return;
    }

    if (!video || video.readyState < 2) {
      if (headPose) {
        tempEuler.set(headPose[0], headPose[1], headPose[2]);
        targetQuat.setFromEuler(tempEuler);
        currentQuat.slerp(targetQuat, ROTATION_LERP);
        mesh.quaternion.copy(currentQuat);
      }
      return;
    }

    const now = performance.now();
    if (!ready || !landmarker) {
      return;
    }
    if (now - lastDetectRef.current < DETECT_INTERVAL_MS) {
      return;
    }
    lastDetectRef.current = now;

    const result = landmarker.detectForVideo(video, now);
    const landmarks = result.faceLandmarks?.[0];

    if (!landmarks || landmarks.length === 0) {
      mesh.visible = false;
      return;
    }

    mesh.visible = true;

    const videoWidth = video.videoWidth;
    const videoHeight = video.videoHeight;
    const targetWidth = TEXTURE_SIZE;
    const targetHeight = Math.max(1, Math.round(TEXTURE_SIZE * (videoHeight / videoWidth)));
    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
    }

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    ctx.restore();
    activeTexture.needsUpdate = true;

    if (!hasGeometryRef.current) {
      const points = landmarks.map((landmark) => [landmark.x, landmark.y]);
      const delaunay = Delaunator.from(points);
      const positions = new Float32Array(landmarks.length * 3);
      const uvs = new Float32Array(landmarks.length * 2);

      geometry.setAttribute('position', new BufferAttribute(positions, 3));
      geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
      geometry.setIndex(new BufferAttribute(delaunay.triangles, 1));
      geometry.computeVertexNormals();

      positionsRef.current = positions;
      uvsRef.current = uvs;
      hasGeometryRef.current = true;
    }

    const positions = positionsRef.current;
    const uvs = uvsRef.current;
    if (!positions || !uvs) {
      return;
    }

    const aspect = videoWidth / videoHeight;
    const scaleX = aspect >= 1 ? aspect : 1;
    const scaleY = aspect >= 1 ? 1 : 1 / aspect;

    for (let i = 0; i < landmarks.length; i++) {
      const landmark = landmarks[i];
      const targetX = (landmark.x - 0.5) * 2 * scaleX;
      const targetY = (0.5 - landmark.y) * 2 * scaleY;
      const targetZ = -landmark.z * DEPTH_SCALE;

      const posIndex = i * 3;
      positions[posIndex] += (targetX - positions[posIndex]) * POSITION_SMOOTHING;
      positions[posIndex + 1] += (targetY - positions[posIndex + 1]) * POSITION_SMOOTHING;
      positions[posIndex + 2] += (targetZ - positions[posIndex + 2]) * POSITION_SMOOTHING;

      const uvIndex = i * 2;
      uvs[uvIndex] = landmark.x;
      uvs[uvIndex + 1] = 1 - landmark.y;
    }

    const positionAttr = geometry.getAttribute('position') as BufferAttribute;
    const uvAttr = geometry.getAttribute('uv') as BufferAttribute;
    positionAttr.needsUpdate = true;
    uvAttr.needsUpdate = true;

    frameCounterRef.current += 1;
    if (frameCounterRef.current % NORMALS_EVERY_N_FRAMES === 0) {
      geometry.computeVertexNormals();
    }

    const matrixData = result.facialTransformationMatrixes?.[0]?.data;
    if (matrixData && matrixData.length === 16) {
      matrix.fromArray(matrixData);
      matrix.decompose(tempPos, targetQuat, tempScale);
      currentQuat.slerp(targetQuat, ROTATION_LERP);
      mesh.quaternion.copy(currentQuat);
    } else if (headPose) {
      tempEuler.set(headPose[0], headPose[1], headPose[2]);
      targetQuat.setFromEuler(tempEuler);
      currentQuat.slerp(targetQuat, ROTATION_LERP);
      mesh.quaternion.copy(currentQuat);
    }
  });

  const ambientIntensity = isActive ? 0.7 : 0.5;
  const keyIntensity = isActive ? 0.6 : 0.45;

  return (
    <>
      <ambientLight intensity={ambientIntensity} />
      <directionalLight position={[2, 2, 4]} intensity={keyIntensity} />
      <directionalLight position={[-1, -1, 2]} intensity={0.2} />

      <mesh ref={meshRef} scale={1.6}>
        <primitive object={geometryRef.current} attach="geometry" />
        <meshBasicMaterial
          map={texture ?? undefined}
          color={texture ? '#ffffff' : '#d4a84b'}
        />
      </mesh>
    </>
  );
}

export const RealtimeAvatarRenderer: React.FC<AvatarRendererProps> = (props) => {
  const { stream, isActive = false, headPose } = props;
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
      <FaceTextureScene stream={stream ?? null} isActive={isActive} headPose={headPose} />
    </Canvas>
  );
};

export default RealtimeAvatarRenderer;
