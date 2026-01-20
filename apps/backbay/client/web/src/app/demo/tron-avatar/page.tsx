'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import {
  TronAvatarRenderer,
  TRON_PRESETS,
  type TronEffectSettings,
  type TronPresetName,
} from '@/components/three/avatar/TronAvatarRenderer';
import { CameraFilterRenderer } from '@/components/three/avatar/CameraFilterRenderer';
import { CAMERA_FILTERS } from '@/components/three/avatar/cameraFilterShaders';

const COLORS = {
  void: '#070a0f',
  shadow: '#0b0f18',
  cyan: '#00f0ff',
  cyanSoft: '#4be4ff',
  blue: '#1c2b6b',
  gold: '#d4a84b',
  amber: '#f3b34b',
  ink: '#121826',
  mist: '#c7d2ff',
  mute: '#6c758b',
};

const pulse = keyframes`
  0%, 100% { opacity: 0.55; }
  50% { opacity: 0.9; }
`;

const Container = styled.div`
  height: 100vh;
  overflow-y: auto;
  overflow-x: hidden;
  background:
    radial-gradient(circle at top left, rgba(0, 240, 255, 0.18), transparent 55%),
    radial-gradient(circle at 80% 10%, rgba(255, 205, 100, 0.12), transparent 50%),
    linear-gradient(135deg, ${COLORS.void}, ${COLORS.shadow});
  color: ${COLORS.mist};
  font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
`;

const Layout = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: 28px;
  padding: 32px;
  min-height: 100vh;

  @media (max-width: 980px) {
    grid-template-columns: 1fr;
  }
`;

const Stage = styled.div`
  position: relative;
  border-radius: 28px;
  overflow: hidden;
  background:
    radial-gradient(circle at 50% 20%, rgba(0, 240, 255, 0.12), transparent 55%),
    linear-gradient(160deg, rgba(8, 12, 20, 0.98), rgba(4, 6, 10, 0.98));
  border: 1px solid rgba(0, 240, 255, 0.2);
  box-shadow:
    0 20px 60px rgba(0, 0, 0, 0.5),
    0 0 60px rgba(0, 240, 255, 0.08);
  min-height: 480px;
`;

const StageFrame = styled.div`
  position: absolute;
  inset: 0;
  border: 1px solid rgba(255, 205, 100, 0.1);
  pointer-events: none;
`;

const StageCanvas = styled.div`
  position: absolute;
  inset: 0;
`;

const Overlay = styled.div`
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: ${COLORS.mute};
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.24em;
  text-align: center;
  padding: 32px;
`;

const Pip = styled.video`
  position: absolute;
  bottom: 24px;
  left: 24px;
  width: 118px;
  height: 118px;
  border-radius: 999px;
  border: 2px solid rgba(212, 168, 75, 0.7);
  object-fit: cover;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
  transform: scaleX(-1);
  background: ${COLORS.ink};
`;

const Panel = styled.div`
  position: relative;
  border-radius: 20px;
  padding: 24px;
  background: rgba(9, 12, 20, 0.86);
  border: 1px solid rgba(0, 240, 255, 0.18);
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.4);
  display: flex;
  flex-direction: column;
  gap: 18px;
`;

const PanelTitle = styled.h1`
  margin: 0;
  font-size: 14px;
  text-transform: uppercase;
  letter-spacing: 0.25em;
  color: ${COLORS.cyan};
`;

const PanelSubtitle = styled.p`
  margin: 0;
  font-size: 12px;
  color: ${COLORS.mute};
  line-height: 1.6;
`;

const Divider = styled.div`
  height: 1px;
  background: linear-gradient(90deg, rgba(0, 240, 255, 0.2), transparent);
`;

const ControlRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
`;

const Button = styled.button<{ $tone?: 'primary' | 'warning' }>`
  border: 1px solid rgba(0, 240, 255, 0.35);
  background: rgba(0, 240, 255, 0.12);
  color: ${COLORS.cyanSoft};
  padding: 10px 16px;
  border-radius: 10px;
  font-size: 11px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  cursor: pointer;
  transition: all 0.2s ease;

  ${({ $tone }) =>
    $tone === 'warning'
      ? `
        border-color: rgba(243, 179, 75, 0.45);
        background: rgba(243, 179, 75, 0.16);
        color: ${COLORS.amber};
      `
      : ''}

  &:hover {
    transform: translateY(-1px);
    box-shadow: 0 8px 16px rgba(0, 0, 0, 0.25);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
    transform: none;
    box-shadow: none;
  }
`;

const FileLabel = styled.label`
  border: 1px dashed rgba(0, 240, 255, 0.25);
  color: ${COLORS.mist};
  padding: 10px 16px;
  border-radius: 10px;
  font-size: 11px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  cursor: pointer;
`;

const FileInput = styled.input`
  display: none;
`;

const StatGrid = styled.div`
  display: grid;
  gap: 10px;
`;

const ControlGroup = styled.div`
  display: grid;
  gap: 10px;
`;

const Select = styled.select`
  width: 100%;
  border-radius: 10px;
  border: 1px solid rgba(0, 240, 255, 0.2);
  background: rgba(9, 12, 20, 0.9);
  color: ${COLORS.mist};
  padding: 10px 12px;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.18em;
`;

const RangeRow = styled.div`
  display: grid;
  gap: 6px;
`;

const RangeHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.16em;
  color: ${COLORS.mist};
`;

const RangeValue = styled.span`
  color: ${COLORS.cyanSoft};
`;

const RangeInput = styled.input`
  width: 100%;
  accent-color: ${COLORS.cyan};
`;

const StatRow = styled.div`
  display: flex;
  justify-content: space-between;
  font-size: 11px;
`;

const StatLabel = styled.span`
  color: ${COLORS.mute};
  text-transform: uppercase;
  letter-spacing: 0.12em;
`;

const StatValue = styled.span<{ $ok?: boolean }>`
  color: ${({ $ok }) => ($ok ? COLORS.cyanSoft : COLORS.gold)};
`;

const ErrorCard = styled.div`
  border-radius: 12px;
  border: 1px solid rgba(255, 88, 88, 0.4);
  padding: 12px 14px;
  font-size: 12px;
  color: #ff7a7a;
  background: rgba(40, 8, 12, 0.7);
`;

const PulseDot = styled.span`
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${COLORS.cyan};
  margin-right: 6px;
  animation: ${pulse} 2s ease-in-out infinite;
`;

const READY_STATE_LABELS = [
  'EMPTY',
  'HAVE_METADATA',
  'HAVE_CURRENT_DATA',
  'HAVE_FUTURE_DATA',
  'HAVE_ENOUGH_DATA',
];

type Capability = boolean | null;

type BackgroundOption = {
  id: string;
  label: string;
  url?: string;
};

const BACKGROUNDS: BackgroundOption[] = [
  { id: 'none', label: 'None' },
  { id: 'etch', label: 'Etched Cathedral', url: '/backbay-bg-etch.webp' },
  { id: 'etch-reveal', label: 'Etch Reveal', url: '/backbay-bg-etch-reveal.webp' },
  { id: 'sigil', label: 'Sigil Veil', url: '/backbay-bg.png' },
  { id: 'animated', label: 'Animated Grid', url: '/backbay-bg-animated.webp' },
];

export default function TronAvatarDemo() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [mode, setMode] = useState<'idle' | 'camera' | 'file'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [preset, setPreset] = useState<TronPresetName>('backbay');
  const [effect, setEffect] = useState<TronEffectSettings>({ ...TRON_PRESETS.backbay });
  const [backgroundId, setBackgroundId] = useState('etch');
  const [backgroundMix, setBackgroundMix] = useState(0.9);
  const defaultFilterId =
    CAMERA_FILTERS.find((filter) => filter.id === 'original')?.id ??
    CAMERA_FILTERS[0]?.id ??
    'original';
  const [rendererMode, setRendererMode] = useState<'tron' | 'filters'>('tron');
  const [filterId, setFilterId] = useState(defaultFilterId);
  const [readyState, setReadyState] = useState(0);
  const [videoSize, setVideoSize] = useState({ width: 0, height: 0 });
  const [capabilities, setCapabilities] = useState<{
    webgl2: Capability;
    faceDetector: Capability;
    getUserMedia: Capability;
    captureStream: Capability;
  }>({
    webgl2: null,
    faceDetector: null,
    getUserMedia: null,
    captureStream: null,
  });

  const previewRef = useRef<HTMLVideoElement | null>(null);
  const fileUrlRef = useRef<string | null>(null);

  const applyPreset = useCallback((nextPreset: TronPresetName) => {
    setPreset(nextPreset);
    setEffect({ ...TRON_PRESETS[nextPreset] });
  }, []);

  const updateEffect = useCallback(
    <K extends keyof TronEffectSettings>(key: K, value: TronEffectSettings[K]) => {
      setEffect((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const background = useMemo(() => {
    const selected = BACKGROUNDS.find((option) => option.id === backgroundId);
    if (!selected || !selected.url) {
      return undefined;
    }
    return { url: selected.url, mix: backgroundMix };
  }, [backgroundId, backgroundMix]);

  const stopStream = useCallback(() => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }
    setStream(null);
    setMode('idle');
    const preview = previewRef.current;
    if (preview) {
      preview.pause();
      preview.srcObject = null;
      preview.removeAttribute('src');
      preview.load();
    }
    if (fileUrlRef.current) {
      URL.revokeObjectURL(fileUrlRef.current);
      fileUrlRef.current = null;
    }
  }, [stream]);

  const startCamera = useCallback(async () => {
    setError(null);
    stopStream();
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access is not supported in this browser.');
      return;
    }
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      });
      setStream(mediaStream);
      setMode('camera');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Camera access failed.';
      setError(message);
    }
  }, [stopStream]);

  const handleFile = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;
      const preview = previewRef.current;
      if (!preview) {
        setError('Preview element is not ready.');
        return;
      }

      setError(null);
      stopStream();

      const videoProto = HTMLVideoElement.prototype as HTMLVideoElement & {
        captureStream?: () => MediaStream;
        mozCaptureStream?: () => MediaStream;
      };
      const canCapture =
        typeof videoProto.captureStream === 'function' ||
        typeof videoProto.mozCaptureStream === 'function';
      if (!canCapture) {
        setError('Video captureStream is not supported in this browser.');
        return;
      }

      if (fileUrlRef.current) {
        URL.revokeObjectURL(fileUrlRef.current);
      }
      fileUrlRef.current = URL.createObjectURL(file);
      preview.srcObject = null;
      preview.src = fileUrlRef.current;
      preview.loop = true;
      preview.muted = true;
      preview.play().catch(() => {
        // Autoplay may require user gesture.
      });

      const captured =
        preview.captureStream?.() ??
        (preview as HTMLVideoElement & { mozCaptureStream?: () => MediaStream })
          .mozCaptureStream?.();

      if (!captured) {
        setError('Failed to capture video stream.');
        return;
      }

      setStream(captured);
      setMode('file');
    },
    [stopStream]
  );

  useEffect(() => {
    const preview = previewRef.current;
    if (!preview) return;
    if (mode === 'camera' && stream) {
      preview.src = '';
      preview.srcObject = stream;
      preview.muted = true;
      preview.play().catch(() => {
        // Autoplay may require user gesture.
      });
    }
    if (mode !== 'camera') {
      preview.srcObject = null;
    }
  }, [mode, stream]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      const preview = previewRef.current;
      if (!preview) return;
      setReadyState(preview.readyState);
      setVideoSize({ width: preview.videoWidth, height: preview.videoHeight });
    }, 250);

    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    const canvas = document.createElement('canvas');
    const videoProto = HTMLVideoElement.prototype as HTMLVideoElement & {
      captureStream?: () => MediaStream;
      mozCaptureStream?: () => MediaStream;
    };
    setCapabilities({
      webgl2: !!canvas.getContext('webgl2'),
      faceDetector: 'FaceDetector' in window,
      getUserMedia: !!navigator.mediaDevices?.getUserMedia,
      captureStream:
        typeof videoProto.captureStream === 'function' ||
        typeof videoProto.mozCaptureStream === 'function',
    });
  }, []);

  const readyLabel = useMemo(
    () => READY_STATE_LABELS[readyState] ?? 'UNKNOWN',
    [readyState]
  );

  const hasStream = !!stream;

  return (
    <Container>
      <Layout>
        <Stage>
          <StageCanvas>
            {rendererMode === 'tron' ? (
              <TronAvatarRenderer
                stream={stream}
                isActive={hasStream}
                preset={preset}
                effect={effect}
                background={background}
              />
            ) : (
              <CameraFilterRenderer stream={stream} isActive={hasStream} filterId={filterId} />
            )}
          </StageCanvas>
          <StageFrame />
          {!hasStream && (
            <Overlay>
              <div>
                <PulseDot />
                Awaiting input stream
              </div>
            </Overlay>
          )}
          <Pip ref={previewRef} playsInline muted />
        </Stage>

        <Panel>
          <PanelTitle>Tron Renderer Harness</PanelTitle>
          <PanelSubtitle>
            Validate WebGL2 processing, face detection, and stream capture in isolation.
          </PanelSubtitle>

          <Divider />

          <ControlRow>
            <Button onClick={startCamera} disabled={capabilities.getUserMedia === false}>
              Use Camera
            </Button>
            <FileLabel>
              Load Video
              <FileInput type="file" accept="video/*" onChange={handleFile} />
            </FileLabel>
            <Button $tone="warning" onClick={stopStream} disabled={!hasStream}>
              Stop
            </Button>
          </ControlRow>

          {error && <ErrorCard>{error}</ErrorCard>}

          <Divider />

          <ControlGroup>
            <RangeHeader>
              <span>Renderer</span>
            </RangeHeader>
            <Select value={rendererMode} onChange={(event) => setRendererMode(event.target.value as 'tron' | 'filters')}>
              <option value="tron">Tron</option>
              <option value="filters">Camera Filters</option>
            </Select>

            {rendererMode === 'filters' ? (
              <>
                <RangeHeader>
                  <span>Filter</span>
                </RangeHeader>
                <Select value={filterId} onChange={(event) => setFilterId(event.target.value)}>
                  {CAMERA_FILTERS.map((filter) => (
                    <option key={filter.id} value={filter.id}>
                      {filter.label}
                    </option>
                  ))}
                </Select>
              </>
            ) : (
              <>
                <RangeHeader>
                  <span>Preset</span>
                </RangeHeader>
                <Select
                  value={preset}
                  onChange={(event) => applyPreset(event.target.value as TronPresetName)}
                >
                  <option value="backbay">Backbay</option>
                  <option value="halo">Halo</option>
                  <option value="ember">Ember</option>
                  <option value="noir">Noir</option>
                  <option value="vector">Vector</option>
                </Select>

                <RangeHeader>
                  <span>Palette</span>
                </RangeHeader>
                <Select
                  value={effect.palette}
                  onChange={(event) => updateEffect('palette', event.target.value as TronEffectSettings['palette'])}
                >
                  <option value="cyan">Cyan</option>
                  <option value="amber">Amber</option>
                  <option value="violet">Violet</option>
                  <option value="mint">Mint</option>
                  <option value="mono">Mono</option>
                </Select>

                <RangeHeader>
                  <span>Background</span>
                </RangeHeader>
                <Select value={backgroundId} onChange={(event) => setBackgroundId(event.target.value)}>
                  {BACKGROUNDS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </Select>

                <RangeRow>
                  <RangeHeader>
                    <span>Background Mix</span>
                    <RangeValue>{backgroundMix.toFixed(2)}</RangeValue>
                  </RangeHeader>
                  <RangeInput
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={backgroundMix}
                    onChange={(event) => setBackgroundMix(Number(event.target.value))}
                  />
                </RangeRow>

                <RangeRow>
                  <RangeHeader>
                    <span>Edge Mix</span>
                    <RangeValue>{effect.edgeMix.toFixed(2)}</RangeValue>
                  </RangeHeader>
                  <RangeInput
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={effect.edgeMix}
                    onChange={(event) => updateEffect('edgeMix', Number(event.target.value))}
                  />
                </RangeRow>

                <RangeRow>
                  <RangeHeader>
                    <span>Glow Gain</span>
                    <RangeValue>{effect.glowGain.toFixed(2)}</RangeValue>
                  </RangeHeader>
                  <RangeInput
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={effect.glowGain}
                    onChange={(event) => updateEffect('glowGain', Number(event.target.value))}
                  />
                </RangeRow>

                <RangeRow>
                  <RangeHeader>
                    <span>Base Mix</span>
                    <RangeValue>{effect.baseMix.toFixed(2)}</RangeValue>
                  </RangeHeader>
                  <RangeInput
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={effect.baseMix}
                    onChange={(event) => updateEffect('baseMix', Number(event.target.value))}
                  />
                </RangeRow>

                <RangeRow>
                  <RangeHeader>
                    <span>Base Desat</span>
                    <RangeValue>{effect.baseDesat.toFixed(2)}</RangeValue>
                  </RangeHeader>
                  <RangeInput
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={effect.baseDesat}
                    onChange={(event) => updateEffect('baseDesat', Number(event.target.value))}
                  />
                </RangeRow>

                <RangeRow>
                  <RangeHeader>
                    <span>Scanlines</span>
                    <RangeValue>{effect.scanline.toFixed(2)}</RangeValue>
                  </RangeHeader>
                  <RangeInput
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={effect.scanline}
                    onChange={(event) => updateEffect('scanline', Number(event.target.value))}
                  />
                </RangeRow>

                <RangeRow>
                  <RangeHeader>
                    <span>Glitch</span>
                    <RangeValue>{effect.glitch.toFixed(2)}</RangeValue>
                  </RangeHeader>
                  <RangeInput
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={effect.glitch}
                    onChange={(event) => updateEffect('glitch', Number(event.target.value))}
                  />
                </RangeRow>

                <RangeRow>
                  <RangeHeader>
                    <span>Vignette</span>
                    <RangeValue>{effect.vignette.toFixed(2)}</RangeValue>
                  </RangeHeader>
                  <RangeInput
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={effect.vignette}
                    onChange={(event) => updateEffect('vignette', Number(event.target.value))}
                  />
                </RangeRow>

                <RangeRow>
                  <RangeHeader>
                    <span>Neon Intensity</span>
                    <RangeValue>{effect.neonIntensity.toFixed(2)}</RangeValue>
                  </RangeHeader>
                  <RangeInput
                    type="range"
                    min="0"
                    max="2"
                    step="0.01"
                    value={effect.neonIntensity}
                    onChange={(event) => updateEffect('neonIntensity', Number(event.target.value))}
                  />
                </RangeRow>

                <RangeRow>
                  <RangeHeader>
                    <span>Center Focus</span>
                    <RangeValue>{effect.centerBoost.toFixed(2)}</RangeValue>
                  </RangeHeader>
                  <RangeInput
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={effect.centerBoost}
                    onChange={(event) => updateEffect('centerBoost', Number(event.target.value))}
                  />
                </RangeRow>
              </>
            )}
          </ControlGroup>

          <Divider />

          <StatGrid>
            <StatRow>
              <StatLabel>WebGL2</StatLabel>
              <StatValue $ok={capabilities.webgl2 === true}>
                {capabilities.webgl2 === null ? 'Checking' : capabilities.webgl2 ? 'Ready' : 'Missing'}
              </StatValue>
            </StatRow>
            <StatRow>
              <StatLabel>FaceDetector</StatLabel>
              <StatValue $ok={capabilities.faceDetector === true}>
                {capabilities.faceDetector === null
                  ? 'Checking'
                  : capabilities.faceDetector
                  ? 'Supported'
                  : 'Unavailable'}
              </StatValue>
            </StatRow>
            <StatRow>
              <StatLabel>getUserMedia</StatLabel>
              <StatValue $ok={capabilities.getUserMedia === true}>
                {capabilities.getUserMedia === null
                  ? 'Checking'
                  : capabilities.getUserMedia
                  ? 'Ready'
                  : 'Blocked'}
              </StatValue>
            </StatRow>
            <StatRow>
              <StatLabel>captureStream</StatLabel>
              <StatValue $ok={capabilities.captureStream === true}>
                {capabilities.captureStream === null
                  ? 'Checking'
                  : capabilities.captureStream
                  ? 'Ready'
                  : 'Unavailable'}
              </StatValue>
            </StatRow>
            <StatRow>
              <StatLabel>Mode</StatLabel>
              <StatValue $ok={hasStream}>{mode.toUpperCase()}</StatValue>
            </StatRow>
            <StatRow>
              <StatLabel>Video Ready</StatLabel>
              <StatValue $ok={readyState >= 2}>{readyLabel}</StatValue>
            </StatRow>
            <StatRow>
              <StatLabel>Video Size</StatLabel>
              <StatValue $ok={videoSize.width > 0}>
                {videoSize.width}x{videoSize.height}
              </StatValue>
            </StatRow>
          </StatGrid>
        </Panel>
      </Layout>
    </Container>
  );
}
