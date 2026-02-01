'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { AvatarRendererProps } from '@backbay/bb-ui';

import { NeuralAvatarRenderer } from './NeuralAvatarRenderer';

type FaceDetection = { boundingBox: DOMRectReadOnly };
type FaceDetectorInstance = { detect: (input: ImageBitmapSource) => Promise<FaceDetection[]> };
type FaceDetectorConstructor = new (options: {
  fastMode?: boolean;
  maxDetectedFaces?: number;
}) => FaceDetectorInstance;

const MIRROR_VIDEO = true;
const DETECT_WIDTH = 320;
const FACE_DETECT_INTERVAL_MS = 100;
const BG_UPLOAD_INTERVAL_MS = 1000 / 30;

const DEFAULT_FACE = { cx: 0.5, cy: 0.5, rx: -1, ry: -1 };

type TronPaletteName = 'cyan' | 'amber' | 'violet' | 'mint' | 'mono';
type TronColor = [number, number, number];

type TronPalette = {
  primary: TronColor;
  secondary: TronColor;
  fill: TronColor;
};

export type TronEffectSettings = {
  palette: TronPaletteName;
  edgeLow: number;
  edgeHigh: number;
  glowGain: number;
  edgeMix: number;
  baseMix: number;
  baseDesat: number;
  scanline: number;
  glitch: number;
  vignette: number;
  neonIntensity: number;
  centerBoost: number;
};

export type TronPresetName = 'backbay' | 'halo' | 'ember' | 'noir' | 'vector';

export type TronBackgroundConfig = {
  url?: string;
  mix?: number;
  fit?: 'cover' | 'contain';
};

const PALETTES: Record<TronPaletteName, TronPalette> = {
  cyan: {
    primary: [0.05, 0.95, 1.0],
    secondary: [0.02, 0.35, 1.0],
    fill: [0.08, 0.14, 0.24],
  },
  amber: {
    primary: [1.0, 0.78, 0.3],
    secondary: [1.0, 0.5, 0.12],
    fill: [0.2, 0.12, 0.05],
  },
  violet: {
    primary: [0.86, 0.45, 1.0],
    secondary: [0.42, 0.2, 0.9],
    fill: [0.12, 0.08, 0.2],
  },
  mint: {
    primary: [0.2, 1.0, 0.72],
    secondary: [0.1, 0.6, 0.5],
    fill: [0.07, 0.15, 0.12],
  },
  mono: {
    primary: [0.92, 0.95, 1.0],
    secondary: [0.5, 0.56, 0.68],
    fill: [0.08, 0.1, 0.14],
  },
};

const DEFAULT_SETTINGS: TronEffectSettings = {
  palette: 'cyan',
  edgeLow: 0.24,
  edgeHigh: 0.6,
  glowGain: 0.42,
  edgeMix: 0.55,
  baseMix: 0.6,
  baseDesat: 0.2,
  scanline: 0.2,
  glitch: 0.12,
  vignette: 0.18,
  neonIntensity: 0.95,
  centerBoost: 0.75,
};

export const TRON_PRESETS: Record<TronPresetName, TronEffectSettings> = {
  backbay: {
    ...DEFAULT_SETTINGS,
    palette: 'amber',
    edgeMix: 0.35,
    glowGain: 0.28,
    baseMix: 0.78,
    baseDesat: 0.55,
    scanline: 1.0,
    glitch: 1.0,
    vignette: 1.0,
    neonIntensity: 0.66,
    centerBoost: 1.0,
  },
  halo: {
    ...DEFAULT_SETTINGS,
    baseMix: 0.7,
    edgeMix: 0.45,
    glowGain: 0.5,
    glitch: 0.05,
    scanline: 0.15,
  },
  ember: {
    ...DEFAULT_SETTINGS,
    palette: 'amber',
    baseMix: 0.62,
    edgeMix: 0.5,
    glowGain: 0.45,
    neonIntensity: 1.05,
  },
  noir: {
    ...DEFAULT_SETTINGS,
    palette: 'mono',
    baseMix: 0.78,
    edgeMix: 0.35,
    glowGain: 0.28,
    baseDesat: 0.55,
    scanline: 0.1,
    glitch: 0.04,
  },
  vector: {
    ...DEFAULT_SETTINGS,
    palette: 'cyan',
    baseMix: 0.35,
    edgeMix: 0.85,
    glowGain: 0.7,
    scanline: 0.35,
  },
};

function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function resolveSettings(
  preset?: TronPresetName,
  overrides?: Partial<TronEffectSettings>
): TronEffectSettings {
  const base = preset ? TRON_PRESETS[preset] ?? DEFAULT_SETTINGS : DEFAULT_SETTINGS;
  const merged = { ...base, ...overrides };
  const edgeLow = clamp01(merged.edgeLow);
  const edgeHigh = Math.max(edgeLow + 0.05, clamp01(merged.edgeHigh));

  return {
    ...merged,
    edgeLow,
    edgeHigh,
    glowGain: clamp01(merged.glowGain),
    edgeMix: clamp01(merged.edgeMix),
    baseMix: clamp01(merged.baseMix),
    baseDesat: clamp01(merged.baseDesat),
    scanline: clamp01(merged.scanline),
    glitch: clamp01(merged.glitch),
    vignette: clamp01(merged.vignette),
    neonIntensity: Math.max(0, merged.neonIntensity ?? DEFAULT_SETTINGS.neonIntensity),
    centerBoost: clamp01(merged.centerBoost),
  };
}

const VERT_SHADER = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SHADER = `#version 300 es
precision highp float;
uniform sampler2D u_tex;
uniform sampler2D u_bg_tex;
uniform vec2 u_res;
uniform vec2 u_bg_res;
uniform float u_time;
uniform vec4 u_face;
uniform float u_intensity;
uniform float u_mirror;
uniform float u_bg_mix;
uniform float u_bg_fit;
uniform float u_edge_low;
uniform float u_edge_high;
uniform float u_glow_gain;
uniform float u_edge_mix;
uniform float u_base_mix;
uniform float u_base_desat;
uniform float u_scan_strength;
uniform float u_glitch_strength;
uniform float u_vignette;
uniform float u_neon_intensity;
uniform float u_mask_boost;
uniform vec3 u_neon_primary;
uniform vec3 u_neon_secondary;
uniform vec3 u_fill_color;
in vec2 v_uv;
out vec4 outColor;

float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

float faceMask(vec2 uv) {
  if (u_face.z <= 0.0 || u_face.w <= 0.0) return 0.0;
  vec2 p = uv - u_face.xy;
  p.x /= u_face.z;
  p.y /= u_face.w;
  float d = dot(p, p);
  return 1.0 - smoothstep(0.90, 1.05, d);
}

void main() {
  float mirror = clamp(u_mirror, 0.0, 1.0);
  vec2 videoUv = vec2(mix(v_uv.x, 1.0 - v_uv.x, mirror), v_uv.y);
  vec2 px = 1.0 / u_res;

  float l00 = lum(texture(u_tex, videoUv + px * vec2(-1.0,-1.0)).rgb);
  float l10 = lum(texture(u_tex, videoUv + px * vec2( 0.0,-1.0)).rgb);
  float l20 = lum(texture(u_tex, videoUv + px * vec2( 1.0,-1.0)).rgb);

  float l01 = lum(texture(u_tex, videoUv + px * vec2(-1.0, 0.0)).rgb);
  float l11 = lum(texture(u_tex, videoUv + px * vec2( 0.0, 0.0)).rgb);
  float l21 = lum(texture(u_tex, videoUv + px * vec2( 1.0, 0.0)).rgb);

  float l02 = lum(texture(u_tex, videoUv + px * vec2(-1.0, 1.0)).rgb);
  float l12 = lum(texture(u_tex, videoUv + px * vec2( 0.0, 1.0)).rgb);
  float l22 = lum(texture(u_tex, videoUv + px * vec2( 1.0, 1.0)).rgb);

  float gx = (-1.0*l00 + 1.0*l20) + (-2.0*l01 + 2.0*l21) + (-1.0*l02 + 1.0*l22);
  float gy = (-1.0*l00 - 2.0*l10 - 1.0*l20) + (1.0*l02 + 2.0*l12 + 1.0*l22);
  float edge = sqrt(gx*gx + gy*gy);

  edge = smoothstep(u_edge_low, u_edge_high, edge);

  float glow = 0.0;
  glow += edge;
  glow += smoothstep(0.15, 0.45, abs(lum(texture(u_tex, videoUv + px*vec2( 2.0, 0.0)).rgb) - l11));
  glow += smoothstep(0.15, 0.45, abs(lum(texture(u_tex, videoUv + px*vec2(-2.0, 0.0)).rgb) - l11));
  glow += smoothstep(0.15, 0.45, abs(lum(texture(u_tex, videoUv + px*vec2( 0.0, 2.0)).rgb) - l11));
  glow += smoothstep(0.15, 0.45, abs(lum(texture(u_tex, videoUv + px*vec2( 0.0,-2.0)).rgb) - l11));
  glow = clamp(glow * u_glow_gain, 0.0, 1.0);

  vec3 neon = (u_neon_primary * edge + u_neon_secondary * glow) * u_neon_intensity;

  float scan = 0.9 + 0.1 * sin((v_uv.y * u_res.y) * 0.75);
  neon *= mix(1.0, scan, u_scan_strength);

  float row = floor(v_uv.y * u_res.y);
  float jitterGate = step(1.0 - (0.006 * u_glitch_strength), fract(sin(row*12.9898 + u_time*3.0)*43758.5453));
  float jitter = jitterGate * u_glitch_strength * (sin(u_time*40.0 + row) * 2.0) * px.x * 3.0;

  vec2 uv2 = videoUv + vec2(jitter, 0.0);
  vec3 base = texture(u_tex, uv2).rgb;

  vec2 center = (videoUv - vec2(0.5)) / vec2(0.45, 0.6);
  float centerMask = 1.0 - smoothstep(0.35, 1.0, dot(center, center));
  float mask = max(faceMask(videoUv), centerMask * u_mask_boost);
  mask = clamp(mask, 0.0, 1.0);

  vec2 bgUv = v_uv;
  if (u_bg_res.x > 0.0 && u_bg_res.y > 0.0) {
    float coverScale = max(u_res.x / u_bg_res.x, u_res.y / u_bg_res.y);
    float containScale = min(u_res.x / u_bg_res.x, u_res.y / u_bg_res.y);
    float scale = mix(coverScale, containScale, step(0.5, u_bg_fit));
    vec2 scaled = u_bg_res * scale;
    vec2 offset = (scaled - u_res) * 0.5;
    vec2 coord = v_uv * u_res + offset;
    bgUv = coord / scaled;
  }
  vec2 bgUvClamped = clamp(bgUv, 0.0, 1.0);
  vec3 bgSample = texture(u_bg_tex, bgUvClamped).rgb;
  float bgMask = step(0.0, bgUv.x) * step(0.0, bgUv.y) * step(bgUv.x, 1.0) * step(bgUv.y, 1.0);
  vec3 bg = mix(u_fill_color, bgSample, bgMask);
  bg = mix(bg, u_fill_color, 0.2);
  float bgMix = clamp(u_bg_mix * (1.0 - mask), 0.0, 1.0);
  vec3 scene = mix(base, bg, bgMix);

  float luma = lum(scene);
  vec3 gray = vec3(luma);
  vec3 baseDesat = mix(scene, gray, u_base_desat);
  vec3 baseTint = baseDesat * mix(vec3(1.0), u_fill_color, 0.35);

  float vignette = 1.0 - smoothstep(0.2, 0.9, length((videoUv - vec2(0.5)) * vec2(1.1, 1.0)));
  baseTint *= 1.0 - (1.0 - vignette) * u_vignette;

  vec3 tron = mix(baseTint, baseTint + neon, u_edge_mix);
  float mixAmount = mix(u_base_mix, 1.0, mask) * u_intensity;
  vec3 finalRgb = mix(scene, tron, mixAmount);

  outColor = vec4(finalRgb, 1.0);
}
`;

function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string
): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) {
    throw new Error('Failed to create shader');
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || 'Shader compile failed';
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function createProgram(
  gl: WebGL2RenderingContext,
  vertSource: string,
  fragSource: string
): WebGLProgram {
  const vert = compileShader(gl, gl.VERTEX_SHADER, vertSource);
  const frag = compileShader(gl, gl.FRAGMENT_SHADER, fragSource);

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    throw new Error('Failed to create program');
  }

  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.linkProgram(program);

  gl.deleteShader(vert);
  gl.deleteShader(frag);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program) || 'Program link failed';
    gl.deleteProgram(program);
    throw new Error(message);
  }

  return program;
}

export type TronAvatarRendererProps = AvatarRendererProps & {
  preset?: TronPresetName;
  effect?: Partial<TronEffectSettings>;
  background?: TronBackgroundConfig;
};

export const TronAvatarRenderer: React.FC<TronAvatarRendererProps> = (props) => {
  const { stream, isActive = false, preset, effect, background } = props;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const animationRef = useRef<number | null>(null);
  const glRef = useRef<WebGL2RenderingContext | null>(null);
  const programRef = useRef<WebGLProgram | null>(null);
  const vaoRef = useRef<WebGLVertexArrayObject | null>(null);
  const bufferRef = useRef<WebGLBuffer | null>(null);
  const textureRef = useRef<WebGLTexture | null>(null);
  const bgTextureRef = useRef<WebGLTexture | null>(null);
  const bgImageRef = useRef<HTMLImageElement | null>(null);
  const bgMixRef = useRef(0);
  const bgFitRef = useRef(0);
  const bgSizeRef = useRef({ width: 0, height: 0 });
  const lastBgUploadRef = useRef(0);
  const bgDirtyRef = useRef(false);
  const faceRef = useRef({ ...DEFAULT_FACE });
  const isActiveRef = useRef(isActive);
  const lastPlayAttemptRef = useRef(0);
  const settingsRef = useRef<TronEffectSettings>(resolveSettings(preset, effect));
  const startTimeRef = useRef(0);
  const [webglSupported, setWebglSupported] = useState(true);

  const uniformRef = useRef<{
    uTex: WebGLUniformLocation;
    uBgTex: WebGLUniformLocation;
    uRes: WebGLUniformLocation;
    uBgRes: WebGLUniformLocation;
    uTime: WebGLUniformLocation;
    uFace: WebGLUniformLocation;
    uIntensity: WebGLUniformLocation;
    uMirror: WebGLUniformLocation;
    uBgMix: WebGLUniformLocation;
    uBgFit: WebGLUniformLocation;
    uEdgeLow: WebGLUniformLocation;
    uEdgeHigh: WebGLUniformLocation;
    uGlowGain: WebGLUniformLocation;
    uEdgeMix: WebGLUniformLocation;
    uBaseMix: WebGLUniformLocation;
    uBaseDesat: WebGLUniformLocation;
    uScanStrength: WebGLUniformLocation;
    uGlitchStrength: WebGLUniformLocation;
    uVignette: WebGLUniformLocation;
    uNeonIntensity: WebGLUniformLocation;
    uMaskBoost: WebGLUniformLocation;
    uNeonPrimary: WebGLUniformLocation;
    uNeonSecondary: WebGLUniformLocation;
    uFillColor: WebGLUniformLocation;
  } | null>(null);

  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  useEffect(() => {
    settingsRef.current = resolveSettings(preset, effect);
  }, [preset, effect]);

  useEffect(() => {
    const mix = clamp01(background?.mix ?? 0);
    bgMixRef.current = mix;
    bgFitRef.current = background?.fit === 'contain' ? 1 : 0;

    if (!background?.url) {
      bgImageRef.current = null;
      bgDirtyRef.current = false;
      bgSizeRef.current = { width: 0, height: 0 };
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (cancelled) return;
      bgImageRef.current = img;
      bgDirtyRef.current = true;
      bgSizeRef.current = {
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
      };
    };
    img.src = background.url;

    return () => {
      cancelled = true;
      if (bgImageRef.current === img) {
        bgImageRef.current = null;
      }
      if (bgImageRef.current === null) {
        bgSizeRef.current = { width: 0, height: 0 };
      }
    };
  }, [background?.url, background?.mix, background?.fit]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl2', { premultipliedAlpha: false });
    if (!gl) {
      setWebglSupported(false);
      return;
    }

    let program: WebGLProgram | null = null;
    let vao: WebGLVertexArrayObject | null = null;
    let buffer: WebGLBuffer | null = null;
    let texture: WebGLTexture | null = null;
    let bgTexture: WebGLTexture | null = null;

    try {
      program = createProgram(gl, VERT_SHADER, FRAG_SHADER);
      vao = gl.createVertexArray();
      buffer = gl.createBuffer();
      texture = gl.createTexture();
      bgTexture = gl.createTexture();

      if (!vao || !buffer || !texture || !bgTexture) {
        throw new Error('Failed to allocate WebGL resources');
      }

      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

      const aPos = gl.getAttribLocation(program, 'a_pos');
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      gl.bindTexture(gl.TEXTURE_2D, bgTexture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([0, 0, 0, 255])
      );

      const uTex = gl.getUniformLocation(program, 'u_tex');
      const uBgTex = gl.getUniformLocation(program, 'u_bg_tex');
      const uRes = gl.getUniformLocation(program, 'u_res');
      const uBgRes = gl.getUniformLocation(program, 'u_bg_res');
      const uTime = gl.getUniformLocation(program, 'u_time');
      const uFace = gl.getUniformLocation(program, 'u_face');
      const uIntensity = gl.getUniformLocation(program, 'u_intensity');
      const uMirror = gl.getUniformLocation(program, 'u_mirror');
      const uBgMix = gl.getUniformLocation(program, 'u_bg_mix');
      const uBgFit = gl.getUniformLocation(program, 'u_bg_fit');
      const uEdgeLow = gl.getUniformLocation(program, 'u_edge_low');
      const uEdgeHigh = gl.getUniformLocation(program, 'u_edge_high');
      const uGlowGain = gl.getUniformLocation(program, 'u_glow_gain');
      const uEdgeMix = gl.getUniformLocation(program, 'u_edge_mix');
      const uBaseMix = gl.getUniformLocation(program, 'u_base_mix');
      const uBaseDesat = gl.getUniformLocation(program, 'u_base_desat');
      const uScanStrength = gl.getUniformLocation(program, 'u_scan_strength');
      const uGlitchStrength = gl.getUniformLocation(program, 'u_glitch_strength');
      const uVignette = gl.getUniformLocation(program, 'u_vignette');
      const uNeonIntensity = gl.getUniformLocation(program, 'u_neon_intensity');
      const uMaskBoost = gl.getUniformLocation(program, 'u_mask_boost');
      const uNeonPrimary = gl.getUniformLocation(program, 'u_neon_primary');
      const uNeonSecondary = gl.getUniformLocation(program, 'u_neon_secondary');
      const uFillColor = gl.getUniformLocation(program, 'u_fill_color');

      if (
        !uTex ||
        !uBgTex ||
        !uRes ||
        !uBgRes ||
        !uTime ||
        !uFace ||
        !uIntensity ||
        !uMirror ||
        !uBgMix ||
        !uBgFit ||
        !uEdgeLow ||
        !uEdgeHigh ||
        !uGlowGain ||
        !uEdgeMix ||
        !uBaseMix ||
        !uBaseDesat ||
        !uScanStrength ||
        !uGlitchStrength ||
        !uVignette ||
        !uNeonIntensity ||
        !uMaskBoost ||
        !uNeonPrimary ||
        !uNeonSecondary ||
        !uFillColor
      ) {
        throw new Error('Missing shader uniforms');
      }

      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.disable(gl.DEPTH_TEST);

      glRef.current = gl;
      programRef.current = program;
      vaoRef.current = vao;
      bufferRef.current = buffer;
      textureRef.current = texture;
      bgTextureRef.current = bgTexture;
      uniformRef.current = {
        uTex,
        uBgTex,
        uRes,
        uBgRes,
        uTime,
        uFace,
        uIntensity,
        uMirror,
        uBgMix,
        uBgFit,
        uEdgeLow,
        uEdgeHigh,
        uGlowGain,
        uEdgeMix,
        uBaseMix,
        uBaseDesat,
        uScanStrength,
        uGlitchStrength,
        uVignette,
        uNeonIntensity,
        uMaskBoost,
        uNeonPrimary,
        uNeonSecondary,
        uFillColor,
      };
    } catch (err) {
      if (program) gl.deleteProgram(program);
      if (vao) gl.deleteVertexArray(vao);
      if (buffer) gl.deleteBuffer(buffer);
      if (texture) gl.deleteTexture(texture);
      if (bgTexture) gl.deleteTexture(bgTexture);
      console.error('Failed to initialize Tron renderer', err);
      setWebglSupported(false);
      return;
    }

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      if (glRef.current) {
        if (programRef.current) glRef.current.deleteProgram(programRef.current);
        if (vaoRef.current) glRef.current.deleteVertexArray(vaoRef.current);
        if (bufferRef.current) glRef.current.deleteBuffer(bufferRef.current);
        if (textureRef.current) glRef.current.deleteTexture(textureRef.current);
        if (bgTextureRef.current) glRef.current.deleteTexture(bgTextureRef.current);
      }
      glRef.current = null;
      programRef.current = null;
      vaoRef.current = null;
      bufferRef.current = null;
      textureRef.current = null;
      bgTextureRef.current = null;
      uniformRef.current = null;
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (!stream || !webglSupported) {
      video.pause();
      video.srcObject = null;
      return;
    }

    video.srcObject = stream;
    video.play().catch(() => {
      // Autoplay may require user gesture.
    });

    return () => {
      video.pause();
      video.srcObject = null;
    };
  }, [stream, webglSupported]);

  useEffect(() => {
    if (!stream || !webglSupported) {
      faceRef.current = { ...DEFAULT_FACE };
      return;
    }

    const FaceDetectorCtor = (window as Window & { FaceDetector?: FaceDetectorConstructor })
      .FaceDetector;
    if (!FaceDetectorCtor) {
      faceRef.current = { ...DEFAULT_FACE };
      return;
    }

    let detector: FaceDetectorInstance | null = null;
    try {
      detector = new FaceDetectorCtor({ fastMode: true, maxDetectedFaces: 1 });
    } catch {
      faceRef.current = { ...DEFAULT_FACE };
      return;
    }
    if (!detector) {
      faceRef.current = { ...DEFAULT_FACE };
      return;
    }
    const detectCanvas = document.createElement('canvas');
    const detectContext = detectCanvas.getContext('2d', { willReadFrequently: true });
    if (!detectContext) {
      return;
    }

    let cancelled = false;
    let detecting = false;

    const intervalId = window.setInterval(async () => {
      if (cancelled || detecting) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) return;

      detecting = true;
      try {
        const width = DETECT_WIDTH;
        const height = Math.max(1, Math.round(width * (video.videoHeight / video.videoWidth)));
        if (detectCanvas.width !== width || detectCanvas.height !== height) {
          detectCanvas.width = width;
          detectCanvas.height = height;
        }

        detectContext.drawImage(video, 0, 0, width, height);
        const faces = await detector.detect(detectCanvas);
        const bbox = faces[0]?.boundingBox;

        if (!bbox) {
          faceRef.current = { ...DEFAULT_FACE };
          return;
        }

        const cx = (bbox.x + bbox.width * 0.5) / width;
        const cy = (bbox.y + bbox.height * 0.5) / height;
        const rx = (bbox.width / width) * 0.65;
        const ry = (bbox.height / height) * 0.75;

        const k = 0.25;
        const current = faceRef.current;
        current.cx = current.cx * (1 - k) + cx * k;
        current.cy = current.cy * (1 - k) + cy * k;
        current.rx = current.rx < 0 ? rx : current.rx * (1 - k) + rx * k;
        current.ry = current.ry < 0 ? ry : current.ry * (1 - k) + ry * k;
      } catch {
        // Ignore detection errors to keep rendering fluid.
      } finally {
        detecting = false;
      }
    }, FACE_DETECT_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [stream, webglSupported]);

  useEffect(() => {
    if (!webglSupported) return;

    const gl = glRef.current;
    const program = programRef.current;
    const canvas = canvasRef.current;
    const texture = textureRef.current;
    const vao = vaoRef.current;
    const uniforms = uniformRef.current;

    if (!gl || !program || !canvas || !texture || !vao || !uniforms) return;

    if (!stream) {
      gl.clearColor(0.0, 0.0, 0.0, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return;
    }

    let active = true;
    startTimeRef.current = performance.now();

    const render = (now: number) => {
      if (!active) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) {
        if (video && video.paused) {
          const elapsed = now - lastPlayAttemptRef.current;
          if (elapsed > 750) {
            lastPlayAttemptRef.current = now;
            video.play().catch(() => {
              // Autoplay may require user gesture.
            });
          }
        }
        animationRef.current = requestAnimationFrame(render);
        return;
      }

      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        gl.viewport(0, 0, canvas.width, canvas.height);
      }

      gl.useProgram(program);
      gl.bindVertexArray(vao);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);

      const bgTexture = bgTextureRef.current;
      if (bgTexture) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, bgTexture);
        const shouldUploadBg =
          bgImageRef.current &&
          (bgDirtyRef.current || now - lastBgUploadRef.current >= BG_UPLOAD_INTERVAL_MS);
        if (shouldUploadBg && bgImageRef.current) {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bgImageRef.current);
          bgDirtyRef.current = false;
          lastBgUploadRef.current = now;
        }
      }

      gl.uniform1i(uniforms.uTex, 0);
      gl.uniform1i(uniforms.uBgTex, 1);
      gl.uniform2f(uniforms.uRes, canvas.width, canvas.height);
      gl.uniform2f(
        uniforms.uBgRes,
        bgSizeRef.current.width,
        bgSizeRef.current.height
      );
      gl.uniform1f(uniforms.uTime, (now - startTimeRef.current) / 1000);
      gl.uniform1f(uniforms.uIntensity, isActiveRef.current ? 1.0 : 0.8);
      gl.uniform1f(uniforms.uMirror, MIRROR_VIDEO ? 1.0 : 0.0);
      gl.uniform1f(uniforms.uBgMix, bgMixRef.current);
      gl.uniform1f(uniforms.uBgFit, bgFitRef.current);

      const settings = settingsRef.current;
      const palette = PALETTES[settings.palette] ?? PALETTES.cyan;

      gl.uniform1f(uniforms.uEdgeLow, settings.edgeLow);
      gl.uniform1f(uniforms.uEdgeHigh, settings.edgeHigh);
      gl.uniform1f(uniforms.uGlowGain, settings.glowGain);
      gl.uniform1f(uniforms.uEdgeMix, settings.edgeMix);
      gl.uniform1f(uniforms.uBaseMix, settings.baseMix);
      gl.uniform1f(uniforms.uBaseDesat, settings.baseDesat);
      gl.uniform1f(uniforms.uScanStrength, settings.scanline);
      gl.uniform1f(uniforms.uGlitchStrength, settings.glitch);
      gl.uniform1f(uniforms.uVignette, settings.vignette);
      gl.uniform1f(uniforms.uNeonIntensity, settings.neonIntensity);
      gl.uniform1f(uniforms.uMaskBoost, settings.centerBoost);
      gl.uniform3f(uniforms.uNeonPrimary, palette.primary[0], palette.primary[1], palette.primary[2]);
      gl.uniform3f(uniforms.uNeonSecondary, palette.secondary[0], palette.secondary[1], palette.secondary[2]);
      gl.uniform3f(uniforms.uFillColor, palette.fill[0], palette.fill[1], palette.fill[2]);

      const face = faceRef.current;
      const faceX = MIRROR_VIDEO ? 1 - face.cx : face.cx;
      gl.uniform4f(uniforms.uFace, faceX, face.cy, face.rx, face.ry);

      gl.drawArrays(gl.TRIANGLES, 0, 3);
      animationRef.current = requestAnimationFrame(render);
    };

    animationRef.current = requestAnimationFrame(render);

    return () => {
      active = false;
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [stream, webglSupported]);

  if (!webglSupported) {
    return <NeuralAvatarRenderer {...props} />;
  }

  return (
    <>
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        aria-hidden="true"
        tabIndex={-1}
        style={{
          position: 'absolute',
          inset: 0,
          width: '1px',
          height: '1px',
          opacity: 0,
          pointerEvents: 'none',
        }}
      />
      <canvas
        ref={canvasRef}
        style={{ width: '100%', height: '100%', display: 'block', background: 'transparent' }}
      />
    </>
  );
};

export default TronAvatarRenderer;
