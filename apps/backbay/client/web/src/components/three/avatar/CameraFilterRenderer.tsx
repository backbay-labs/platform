'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AvatarRendererProps } from '@backbay/bb-ui';

import { CAMERA_FILTERS } from './cameraFilterShaders';
import { NeuralAvatarRenderer } from './NeuralAvatarRenderer';

const MIRROR_VIDEO = true;

const VERT_SHADER = `#version 300 es
in vec2 a_pos;
uniform float u_mirror;
out vec2 texCoord;
void main() {
  vec2 uv = a_pos * 0.5 + 0.5;
  texCoord = vec2(mix(uv.x, 1.0 - uv.x, clamp(u_mirror, 0.0, 1.0)), uv.y);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

function normalizeFragmentShader(source: string): string {
  let code = source;
  code = code.replace(/#extension[^\n]*\n/g, '');
  code = code.replace(/\btexture2D\b/g, 'texture');
  code = code.replace(/\bgl_FragColor\b/g, 'outColor');
  code = code.replace(/\bvarying\b/g, 'in');
  code = code.replace(/precision\s+(lowp|mediump|highp)\s+float\s*;\s*/g, '');

  return `#version 300 es\nprecision highp float;\nout vec4 outColor;\n${code}`;
}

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

export type CameraFilterRendererProps = AvatarRendererProps & {
  filterId?: string;
};

export const CameraFilterRenderer: React.FC<CameraFilterRendererProps> = ({
  stream,
  isActive = false,
  filterId = 'original',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const glRef = useRef<WebGL2RenderingContext | null>(null);
  const programRef = useRef<WebGLProgram | null>(null);
  const vaoRef = useRef<WebGLVertexArrayObject | null>(null);
  const bufferRef = useRef<WebGLBuffer | null>(null);
  const textureRef = useRef<WebGLTexture | null>(null);
  const animationRef = useRef<number | null>(null);
  const startTimeRef = useRef(0);
  const isActiveRef = useRef(isActive);
  const lastPlayAttemptRef = useRef(0);
  const [webglSupported, setWebglSupported] = useState(true);

  const filterSource = useMemo(() => {
    const match = CAMERA_FILTERS.find((filter) => filter.id === filterId);
    return match?.source ?? CAMERA_FILTERS[0]?.source ?? '';
  }, [filterId]);

  const uniformsRef = useRef<{
    uMirror?: WebGLUniformLocation | null;
    iResolution?: WebGLUniformLocation | null;
    iGlobalTime?: WebGLUniformLocation | null;
    iTime?: WebGLUniformLocation | null;
    uTime?: WebGLUniformLocation | null;
    iChannel0?: WebGLUniformLocation | null;
  } | null>(null);

  useEffect(() => {
    isActiveRef.current = isActive;
  }, [isActive]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl2', { premultipliedAlpha: false });
    if (!gl) {
      setWebglSupported(false);
      return;
    }

    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    const texture = gl.createTexture();

    if (!vao || !buffer || !texture) {
      setWebglSupported(false);
      return;
    }

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.disable(gl.DEPTH_TEST);

    glRef.current = gl;
    vaoRef.current = vao;
    bufferRef.current = buffer;
    textureRef.current = texture;

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      if (glRef.current) {
        if (programRef.current) glRef.current.deleteProgram(programRef.current);
        if (vaoRef.current) glRef.current.deleteVertexArray(vaoRef.current);
        if (bufferRef.current) glRef.current.deleteBuffer(bufferRef.current);
        if (textureRef.current) glRef.current.deleteTexture(textureRef.current);
      }
      glRef.current = null;
      programRef.current = null;
      vaoRef.current = null;
      bufferRef.current = null;
      textureRef.current = null;
      uniformsRef.current = null;
    };
  }, []);

  useEffect(() => {
    const gl = glRef.current;
    const vao = vaoRef.current;
    if (!gl || !vao || !webglSupported) return;

    let program: WebGLProgram | null = null;
    try {
      const fragmentSource = normalizeFragmentShader(filterSource);
      program = createProgram(gl, VERT_SHADER, fragmentSource);
    } catch (err) {
      console.error('Failed to compile camera filter shader', err);
      return;
    }

    const aPos = gl.getAttribLocation(program, 'a_pos');
    gl.bindVertexArray(vao);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uMirror = gl.getUniformLocation(program, 'u_mirror');
    const iResolution = gl.getUniformLocation(program, 'iResolution');
    const iGlobalTime = gl.getUniformLocation(program, 'iGlobalTime');
    const iTime = gl.getUniformLocation(program, 'iTime');
    const uTime = gl.getUniformLocation(program, 'u_time');
    const iChannel0 = gl.getUniformLocation(program, 'iChannel0');

    if (programRef.current) {
      gl.deleteProgram(programRef.current);
    }

    programRef.current = program;
    uniformsRef.current = {
      uMirror,
      iResolution,
      iGlobalTime,
      iTime,
      uTime,
      iChannel0,
    };
  }, [filterSource, webglSupported]);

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
    if (!webglSupported) return;

    const gl = glRef.current;
    const program = programRef.current;
    const canvas = canvasRef.current;
    const texture = textureRef.current;
    const vao = vaoRef.current;
    const uniforms = uniformsRef.current;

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

      if (uniforms.iChannel0) gl.uniform1i(uniforms.iChannel0, 0);
      if (uniforms.uMirror) gl.uniform1f(uniforms.uMirror, MIRROR_VIDEO ? 1.0 : 0.0);
      if (uniforms.iResolution) {
        gl.uniform3f(uniforms.iResolution, canvas.width, canvas.height, 1.0);
      }

      const time = (now - startTimeRef.current) / 1000;
      if (uniforms.iGlobalTime) gl.uniform1f(uniforms.iGlobalTime, time);
      if (uniforms.iTime) gl.uniform1f(uniforms.iTime, time);
      if (uniforms.uTime) gl.uniform1f(uniforms.uTime, time);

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
  }, [stream, webglSupported, filterSource]);

  if (!webglSupported) {
    return <NeuralAvatarRenderer stream={stream} isActive={isActive} />;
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
      <canvas ref={canvasRef} style={{ width: '100%', height: '100%', display: 'block' }} />
    </>
  );
};

export default CameraFilterRenderer;
