# Sentinel Tron Avatar Renderer Spec

## Summary

Add a new in-browser "Tron" avatar renderer for Backbay Sentinel that produces a neon edge glow, scanlines, and subtle glitch effects from the live camera feed. The effect runs fully on-device using WebGL2 and optional built-in `FaceDetector` for a face-localized mask. No external SDKs, CDNs, or vendor integrations are used.

## Goals

- Deliver a real-time Tron-style look in the Sentinel avatar mode using only browser APIs.
- Keep all processing local to the browser (privacy-first).
- Integrate cleanly with the existing `SentinelProvider` dependency injection model.
- Support graceful fallback when WebGL2 or `FaceDetector` is unavailable.

## Non-Goals

- Snapchat-grade landmark tracking or face mesh deformation.
- Any external ML models or third-party SDKs.
- Changes to LiveKit or streaming architecture.
- Replacing the avatar motion SSE pipeline (upload remains unchanged).

## Current Architecture (Relevant Paths)

- Camera stream lifecycle: `packages/bb-ui/src/primitives/three/Sentinel/AvatarMode.tsx`
- Renderer injection: `apps/backbay/client/web/src/components/desktop/Desktop.tsx`
- Existing renderers:
  - `apps/backbay/client/web/src/components/three/avatar/RealtimeAvatarRenderer.tsx`
  - `apps/backbay/client/web/src/components/three/avatar/NeuralAvatarRenderer.tsx`
- Camera permission hook: `packages/bb-ui/src/primitives/three/Sentinel/useCameraPermission.ts`

## Proposed Design

### New Renderer

Create `apps/backbay/client/web/src/components/three/avatar/TronAvatarRenderer.tsx` with a dedicated WebGL2 pipeline:

- Offscreen video element receives the camera stream.
- WebGL2 canvas renders a full-screen triangle.
- Fragment shader performs:
  - Sobel edge detection on the video texture.
  - Neon colorization (cyan/blue palette).
  - Cheap bloom/glow (multiple nearby samples).
  - Scanline modulation and light jitter.
  - Optional face-local mask.

### Integration

- Update `apps/backbay/client/web/src/components/desktop/Desktop.tsx` to support:
  - `NEXT_PUBLIC_AVATAR_RENDERER=tron` to select the new renderer.
  - Fallback to `NeuralAvatarRenderer` when WebGL2 is unavailable.
- No changes to `packages/bb-ui` are required for the first pass.

## UX Behavior

- When Avatar mode is active:
  - The main avatar view shows the Tron-stylized camera feed.
  - The camera PiP remains the raw camera feed (current behavior).
- When camera permission is denied:
  - Existing error UI remains unchanged.
- When WebGL2 is unavailable:
  - Fall back to the `NeuralAvatarRenderer` plane.

## Face Mask (Optional)

If `window.FaceDetector` is supported:

- Downscale frames to 320px width for detection.
- Detect at 8-12 FPS using `FaceDetector`.
- Compute a smoothed ellipse mask in UV space:
  - `cx`, `cy`, `rx`, `ry` updated with a simple low-pass filter.
- Pass `u_face` uniform to the shader.
- Shader applies stronger Tron effects inside the ellipse mask.

If `FaceDetector` is not supported:

- The effect is applied to the full frame.

## Performance Targets

- Render: 30-60 FPS using GPU (WebGL2).
- Face detection: 8-12 FPS on a downscaled frame.
- Avoid `getImageData` in the render loop to keep work on GPU.

## Privacy and Security

- No network calls or external assets.
- No third-party model downloads.
- All processing is on-device and ephemeral.

## Configuration

- `NEXT_PUBLIC_AVATAR_RENDERER=tron` selects the new renderer.
- No other config required.

## Implementation Details

### Components

`TronAvatarRenderer.tsx` will:

- Accept `AvatarRendererProps` (stream, isActive).
- Create:
  - Hidden `<video>` element bound to `stream`.
  - Visible `<canvas>` for WebGL2 output.
- Handle lifecycle:
  - Stop video playback and clear references on unmount.
  - Pause rendering loop when no stream is available.

### Shader Inputs

Uniforms:

- `u_tex` (sampler2D): video frame
- `u_res` (vec2): canvas resolution
- `u_time` (float): seconds since start
- `u_face` (vec4): face ellipse in UV (cx, cy, rx, ry), disabled if rx/ry <= 0

### Fallback Logic

If `canvas.getContext('webgl2')` returns null:

- Render `NeuralAvatarRenderer` instead.

## Testing Plan

Manual checks:

- Camera permission flow still works in Avatar mode.
- `NEXT_PUBLIC_AVATAR_RENDERER=tron` selects Tron output.
- WebGL2 unsupported environment falls back to the plane renderer.
- `FaceDetector` supported browser shows a tighter face-localized effect.
- Effect remains stable when minimizing/restoring Avatar mode.

## Risks

- WebGL2 not supported on some devices or older browsers.
- `FaceDetector` not supported in Safari or Firefox.
- Performance varies on low-end devices.

## Rollout Plan

1. Land the new renderer behind `NEXT_PUBLIC_AVATAR_RENDERER=tron`.
2. Ship to internal build for visual validation and performance checks.
3. Decide if the processed stream should replace the upload frames in a follow-up.

## Future Enhancements (Optional)

- Masked HUD arcs/helmet overlays in the shader.
- Configurable palettes and scanline density.
- Optional use of processed frames for upload in `AvatarMode`.
