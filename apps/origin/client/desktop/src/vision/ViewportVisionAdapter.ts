import type {
  VisionAdapter,
  VisionCaptureOptions,
  VisionFrame,
  VisionTopology,
  VisionChannel,
  VisionCameraPose,
} from "@backbay/bb-ui/vision";
import {
  captureViewportScreenshot,
  listenViewportEvents,
  loadScene,
  openViewport,
  setViewportCamera,
  setViewportRenderOptions,
} from "@/services/viewportService";
import type {
  CaptureScreenshotPayload,
  ScreenshotCapturedPayload,
  SetCameraPayload,
  SetRenderOptionsPayload,
  ViewportEventEnvelope,
} from "@/types/viewport";

export interface ViewportVisionAdapterOptions {
  id?: string;
  label?: string;
  sceneSource: () => string | Promise<string>;
  cameraProvider?: () => SetCameraPayload;
  renderOptions?: SetRenderOptionsPayload;
  screenshot?: CaptureScreenshotPayload;
  topologyProvider?: () => VisionTopology | null;
  timeoutMs?: number;
  autoOpen?: boolean;
}

export class ViewportVisionAdapter implements VisionAdapter {
  id: string;
  label?: string;
  private sceneSource: () => string | Promise<string>;
  private cameraProvider?: () => SetCameraPayload;
  private renderOptions?: SetRenderOptionsPayload;
  private screenshot: CaptureScreenshotPayload;
  private topologyProvider?: () => VisionTopology | null;
  private timeoutMs: number;
  private autoOpen: boolean;

  constructor(options: ViewportVisionAdapterOptions) {
    this.id = options.id ?? "viewport-vision";
    this.label = options.label;
    this.sceneSource = options.sceneSource;
    this.cameraProvider = options.cameraProvider;
    this.renderOptions = options.renderOptions;
    this.screenshot = options.screenshot ?? { format: "png" };
    this.topologyProvider = options.topologyProvider;
    this.timeoutMs = options.timeoutMs ?? 4000;
    this.autoOpen = options.autoOpen ?? true;
  }

  getTopology(): VisionTopology | null {
    return this.topologyProvider?.() ?? null;
  }

  async capture(options?: VisionCaptureOptions): Promise<VisionFrame> {
    const capturedAt = Date.now();

    if (this.autoOpen) {
      await openViewport({ fresh: false });
    }

    const source = await this.sceneSource();
    await loadScene(source, { clear_existing: true });

    const cameraPayload = this.cameraProvider?.();
    if (cameraPayload) {
      await setViewportCamera(cameraPayload);
    }

    if (this.renderOptions) {
      await setViewportRenderOptions(this.renderOptions);
    }

    const requestId = await captureViewportScreenshot(this.screenshot);
    const screenshot = await waitForScreenshot(requestId, this.timeoutMs);

    const channels: VisionChannel[] = [];
    if (screenshot?.image_base64) {
      channels.push({
        id: "color",
        kind: "color",
        data: screenshot.image_base64,
        width: screenshot.width,
        height: screenshot.height,
        meta: { format: screenshot.format, source: "viewport" },
      });
    }

    const camera = options?.includeCamera && cameraPayload ? toVisionCamera(cameraPayload) : undefined;

    return {
      source: this.id,
      capturedAt,
      size: screenshot
        ? { width: screenshot.width, height: screenshot.height }
        : undefined,
      channels,
      camera,
      topology: options?.includeTopology ? this.topologyProvider?.() ?? undefined : undefined,
      meta: {
        requestId,
        sceneSource: source,
        screenshotMissing: !screenshot?.image_base64,
      },
    };
  }
}

function toVisionCamera(payload: SetCameraPayload): VisionCameraPose {
  return {
    position: payload.position,
    target: payload.target,
    fov: payload.fov,
  };
}

async function waitForScreenshot(
  requestId: string,
  timeoutMs: number
): Promise<ScreenshotCapturedPayload | null> {
  return new Promise(async (resolve) => {
    let resolved = false;
    let timeoutId: number | null = null;
    const unlisten = await listenViewportEvents((event: ViewportEventEnvelope) => {
      if (event.message_type !== "ScreenshotCaptured") return;
      if (event.payload.request_id !== requestId) return;
      resolved = true;
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
      unlisten();
      resolve(event.payload);
    });

    timeoutId = window.setTimeout(() => {
      if (resolved) return;
      unlisten();
      resolve(null);
    }, timeoutMs);

    if (timeoutMs <= 0) {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
      unlisten();
      resolve(null);
    }
  });
}
