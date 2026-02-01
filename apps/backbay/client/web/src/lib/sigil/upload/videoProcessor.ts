/**
 * Video Processor
 * Extracts frames, colors, and motion data from uploaded videos
 */

import type { VideoAnalysis, VideoFrame, ExtractedColor } from './types';
import type { SigilStyle } from '../types';

/**
 * Analyze an uploaded video
 */
export async function analyzeVideo(file: File): Promise<VideoAnalysis> {
  const video = await loadVideo(file);

  const duration = video.duration;
  const frameRate = 30; // Assume standard frame rate

  // Extract key frames at regular intervals
  const keyFrames = await extractKeyFrames(video, 5);

  // Analyze colors across frames
  const dominantColors = await analyzeFrameColors(keyFrames);

  // Analyze motion between frames
  const motionIntensity = analyzeMotion(keyFrames);

  // Generate suggestions
  const suggestedStyle = suggestVideoStyle(motionIntensity, dominantColors);
  const suggestedIntentions = generateVideoIntentions(motionIntensity, dominantColors, duration);

  // Cleanup
  URL.revokeObjectURL(video.src);

  return {
    duration,
    frameRate,
    keyFrames,
    dominantColors,
    motionIntensity,
    suggestedStyle,
    suggestedIntentions,
  };
}

/**
 * Load video element from file
 */
async function loadVideo(file: File): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);

    video.onloadedmetadata = () => {
      video.currentTime = 0;
    };

    video.onseeked = () => {
      resolve(video);
    };

    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load video'));
    };

    video.src = url;
    video.preload = 'auto';
    video.muted = true;
  });
}

/**
 * Extract key frames from video
 */
async function extractKeyFrames(video: HTMLVideoElement, count: number): Promise<VideoFrame[]> {
  const frames: VideoFrame[] = [];
  const duration = video.duration;
  const interval = duration / (count + 1);

  for (let i = 1; i <= count; i++) {
    const timestamp = interval * i;
    const frame = await extractFrameAt(video, timestamp);
    frames.push(frame);
  }

  return frames;
}

/**
 * Extract a single frame at a specific timestamp
 */
async function extractFrameAt(video: HTMLVideoElement, timestamp: number): Promise<VideoFrame> {
  return new Promise((resolve, reject) => {
    const seekHandler = () => {
      video.removeEventListener('seeked', seekHandler);

      // Scale down for processing
      const maxDim = 200;
      let width = video.videoWidth;
      let height = video.videoHeight;

      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.floor(width * scale);
        height = Math.floor(height * scale);
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Failed to get canvas context'));
        return;
      }

      ctx.drawImage(video, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const thumbnail = canvas.toDataURL('image/jpeg', 0.7);

      resolve({
        timestamp,
        imageData,
        thumbnail,
      });
    };

    video.addEventListener('seeked', seekHandler);
    video.currentTime = timestamp;
  });
}

/**
 * Analyze colors across all frames
 */
async function analyzeFrameColors(frames: VideoFrame[]): Promise<ExtractedColor[]> {
  const allColors: Map<string, { rgb: { r: number; g: number; b: number }; count: number }> = new Map();

  for (const frame of frames) {
    const { data } = frame.imageData;
    const sampleRate = Math.max(1, Math.floor(data.length / 4 / 1000));

    for (let i = 0; i < data.length; i += 4 * sampleRate) {
      const r = Math.round(data[i] / 32) * 32;
      const g = Math.round(data[i + 1] / 32) * 32;
      const b = Math.round(data[i + 2] / 32) * 32;

      const key = `${r},${g},${b}`;
      const existing = allColors.get(key);

      if (existing) {
        existing.count++;
      } else {
        allColors.set(key, { rgb: { r, g, b }, count: 1 });
      }
    }
  }

  // Sort by frequency and take top colors
  const sortedColors = Array.from(allColors.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const totalCount = sortedColors.reduce((sum, c) => sum + c.count, 0);

  return sortedColors.map(c => ({
    hex: `#${c.rgb.r.toString(16).padStart(2, '0')}${c.rgb.g.toString(16).padStart(2, '0')}${c.rgb.b.toString(16).padStart(2, '0')}`,
    rgb: c.rgb,
    percentage: (c.count / totalCount) * 100,
  }));
}

/**
 * Analyze motion intensity between frames
 */
function analyzeMotion(frames: VideoFrame[]): number {
  if (frames.length < 2) return 0;

  let totalDiff = 0;
  let comparisons = 0;

  for (let i = 1; i < frames.length; i++) {
    const prev = frames[i - 1].imageData;
    const curr = frames[i].imageData;

    if (prev.width !== curr.width || prev.height !== curr.height) continue;

    let frameDiff = 0;
    const pixelCount = prev.data.length / 4;
    const sampleRate = Math.max(1, Math.floor(pixelCount / 1000));

    for (let j = 0; j < prev.data.length; j += 4 * sampleRate) {
      const dr = Math.abs(curr.data[j] - prev.data[j]);
      const dg = Math.abs(curr.data[j + 1] - prev.data[j + 1]);
      const db = Math.abs(curr.data[j + 2] - prev.data[j + 2]);

      frameDiff += (dr + dg + db) / 3 / 255;
    }

    totalDiff += frameDiff / Math.floor(pixelCount / sampleRate);
    comparisons++;
  }

  return comparisons > 0 ? Math.min(1, totalDiff / comparisons * 3) : 0;
}

/**
 * Suggest style based on video analysis
 */
function suggestVideoStyle(motionIntensity: number, colors: ExtractedColor[]): SigilStyle {
  // High motion = organic (flowing)
  if (motionIntensity > 0.5) return 'organic';

  // Low motion = runic (static, powerful)
  if (motionIntensity < 0.2) return 'runic';

  // Check colors for hints
  const hasWarmColors = colors.some(c => c.rgb.r > c.rgb.b);
  if (hasWarmColors) return 'gothic';

  return 'circuit';
}

/**
 * Generate intentions from video analysis
 */
function generateVideoIntentions(
  motionIntensity: number,
  colors: ExtractedColor[],
  duration: number
): string[] {
  const intentions: string[] = [];

  // Motion-based
  if (motionIntensity > 0.6) {
    intentions.push('dynamism', 'change', 'flow');
  } else if (motionIntensity > 0.3) {
    intentions.push('balance', 'rhythm', 'cycles');
  } else {
    intentions.push('stillness', 'meditation', 'presence');
  }

  // Duration-based
  if (duration > 60) {
    intentions.push('journey', 'narrative');
  } else if (duration < 10) {
    intentions.push('moment', 'essence');
  }

  // Color-based
  const avgBrightness = colors.reduce((sum, c) =>
    sum + (c.rgb.r + c.rgb.g + c.rgb.b) / 3, 0) / colors.length / 255;

  if (avgBrightness > 0.6) {
    intentions.push('illumination', 'clarity');
  } else if (avgBrightness < 0.3) {
    intentions.push('mystery', 'depth');
  }

  return [...new Set(intentions)].slice(0, 5);
}

/**
 * Create video thumbnail
 */
export async function createVideoThumbnail(file: File): Promise<string> {
  const video = await loadVideo(file);

  // Seek to 1 second or 25% of duration
  const seekTime = Math.min(1, video.duration * 0.25);

  return new Promise((resolve, reject) => {
    const seekHandler = () => {
      video.removeEventListener('seeked', seekHandler);

      const maxSize = 200;
      let width = video.videoWidth;
      let height = video.videoHeight;

      if (width > maxSize || height > maxSize) {
        const scale = maxSize / Math.max(width, height);
        width = Math.floor(width * scale);
        height = Math.floor(height * scale);
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Failed to get canvas context'));
        return;
      }

      ctx.drawImage(video, 0, 0, width, height);

      URL.revokeObjectURL(video.src);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };

    video.addEventListener('seeked', seekHandler);
    video.currentTime = seekTime;
  });
}
