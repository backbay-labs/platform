/**
 * Image Processor
 * Extracts colors, shapes, and visual features from uploaded images
 */

import type { ImageAnalysis, ExtractedColor, ExtractedShape } from './types';
import type { SigilPalette, SigilStyle } from '../types';

/**
 * Analyze an uploaded image
 */
export async function analyzeImage(file: File): Promise<ImageAnalysis> {
  const imageData = await loadImageData(file);

  const dominantColors = extractDominantColors(imageData);
  const brightness = calculateBrightness(imageData);
  const contrast = calculateContrast(imageData);
  const edgeDensity = calculateEdgeDensity(imageData);
  const shapes = detectBasicShapes(imageData);

  const suggestedPalette = suggestPalette(dominantColors, brightness);
  const suggestedStyle = suggestStyle(shapes, edgeDensity, dominantColors);
  const suggestedIntentions = generateIntentions(dominantColors, brightness, edgeDensity);

  return {
    dominantColors,
    brightness,
    contrast,
    shapes,
    edgeDensity,
    aspectRatio: imageData.width / imageData.height,
    suggestedPalette,
    suggestedStyle,
    suggestedIntentions,
  };
}

/**
 * Load image file into ImageData
 */
async function loadImageData(file: File): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      // Scale down large images for processing
      const maxDim = 400;
      let width = img.width;
      let height = img.height;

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

      ctx.drawImage(img, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);

      URL.revokeObjectURL(url);
      resolve(imageData);
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image'));
    };

    img.src = url;
  });
}

/**
 * Extract dominant colors using k-means clustering
 */
function extractDominantColors(imageData: ImageData, k: number = 5): ExtractedColor[] {
  const { data, width, height } = imageData;
  const pixels: { r: number; g: number; b: number }[] = [];

  // Sample pixels (every nth pixel for performance)
  const sampleRate = Math.max(1, Math.floor((width * height) / 5000));

  for (let i = 0; i < data.length; i += 4 * sampleRate) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];

    // Skip transparent pixels
    if (a < 128) continue;

    pixels.push({ r, g, b });
  }

  if (pixels.length === 0) {
    return [{ hex: '#888888', rgb: { r: 136, g: 136, b: 136 }, percentage: 100 }];
  }

  // Simple k-means clustering
  const clusters = kMeansClustering(pixels, k);

  // Sort by frequency and convert to ExtractedColor
  return clusters
    .sort((a, b) => b.count - a.count)
    .slice(0, k)
    .map(cluster => ({
      hex: rgbToHex(cluster.center),
      rgb: cluster.center,
      percentage: (cluster.count / pixels.length) * 100,
      name: getColorName(cluster.center),
    }));
}

/**
 * Simple k-means clustering for colors
 */
function kMeansClustering(
  pixels: { r: number; g: number; b: number }[],
  k: number
): { center: { r: number; g: number; b: number }; count: number }[] {
  // Initialize random centers
  const centers = pixels
    .sort(() => Math.random() - 0.5)
    .slice(0, k)
    .map(p => ({ ...p }));

  const iterations = 10;

  for (let iter = 0; iter < iterations; iter++) {
    // Assign pixels to nearest center
    const clusters: { r: number; g: number; b: number }[][] = Array.from({ length: k }, () => []);

    for (const pixel of pixels) {
      let minDist = Infinity;
      let minIdx = 0;

      for (let i = 0; i < centers.length; i++) {
        const dist = colorDistance(pixel, centers[i]);
        if (dist < minDist) {
          minDist = dist;
          minIdx = i;
        }
      }

      clusters[minIdx].push(pixel);
    }

    // Update centers
    for (let i = 0; i < k; i++) {
      if (clusters[i].length > 0) {
        centers[i] = {
          r: Math.round(clusters[i].reduce((s, p) => s + p.r, 0) / clusters[i].length),
          g: Math.round(clusters[i].reduce((s, p) => s + p.g, 0) / clusters[i].length),
          b: Math.round(clusters[i].reduce((s, p) => s + p.b, 0) / clusters[i].length),
        };
      }
    }
  }

  // Final assignment and count
  const result: { center: { r: number; g: number; b: number }; count: number }[] =
    centers.map(c => ({ center: c, count: 0 }));

  for (const pixel of pixels) {
    let minDist = Infinity;
    let minIdx = 0;

    for (let i = 0; i < centers.length; i++) {
      const dist = colorDistance(pixel, centers[i]);
      if (dist < minDist) {
        minDist = dist;
        minIdx = i;
      }
    }

    result[minIdx].count++;
  }

  return result.filter(r => r.count > 0);
}

function colorDistance(a: { r: number; g: number; b: number }, b: { r: number; g: number; b: number }): number {
  return Math.sqrt(
    Math.pow(a.r - b.r, 2) +
    Math.pow(a.g - b.g, 2) +
    Math.pow(a.b - b.b, 2)
  );
}

function rgbToHex({ r, g, b }: { r: number; g: number; b: number }): string {
  return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
}

/**
 * Get approximate color name
 */
function getColorName({ r, g, b }: { r: number; g: number; b: number }): string {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2 / 255;
  const saturation = max === min ? 0 : (max - min) / (1 - Math.abs(2 * lightness - 1)) / 255;

  if (saturation < 0.1) {
    if (lightness < 0.2) return 'black';
    if (lightness > 0.8) return 'white';
    return 'gray';
  }

  // Determine hue
  let hue: number;
  if (max === r) {
    hue = ((g - b) / (max - min)) % 6;
  } else if (max === g) {
    hue = (b - r) / (max - min) + 2;
  } else {
    hue = (r - g) / (max - min) + 4;
  }
  hue = hue * 60;
  if (hue < 0) hue += 360;

  if (hue < 30) return 'red';
  if (hue < 60) return 'orange';
  if (hue < 90) return 'yellow';
  if (hue < 150) return 'green';
  if (hue < 210) return 'cyan';
  if (hue < 270) return 'blue';
  if (hue < 330) return 'purple';
  return 'red';
}

/**
 * Calculate overall brightness
 */
function calculateBrightness(imageData: ImageData): number {
  const { data } = imageData;
  let total = 0;
  let count = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];

    if (a < 128) continue;

    // Perceived brightness formula
    total += (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    count++;
  }

  return count > 0 ? total / count : 0.5;
}

/**
 * Calculate contrast (standard deviation of brightness)
 */
function calculateContrast(imageData: ImageData): number {
  const { data } = imageData;
  const brightnesses: number[] = [];

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];

    if (a < 128) continue;

    brightnesses.push((0.299 * r + 0.587 * g + 0.114 * b) / 255);
  }

  if (brightnesses.length === 0) return 0.5;

  const mean = brightnesses.reduce((a, b) => a + b, 0) / brightnesses.length;
  const variance = brightnesses.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / brightnesses.length;

  return Math.min(1, Math.sqrt(variance) * 4); // Scale to 0-1
}

/**
 * Calculate edge density using Sobel-like gradient
 */
function calculateEdgeDensity(imageData: ImageData): number {
  const { data, width, height } = imageData;
  let edgeSum = 0;

  // Convert to grayscale array
  const gray: number[] = [];
  for (let i = 0; i < data.length; i += 4) {
    gray.push(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  }

  // Calculate gradient magnitude
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;

      // Horizontal gradient
      const gx = gray[idx + 1] - gray[idx - 1];
      // Vertical gradient
      const gy = gray[idx + width] - gray[idx - width];

      edgeSum += Math.sqrt(gx * gx + gy * gy);
    }
  }

  const maxEdge = 255 * Math.sqrt(2) * (width - 2) * (height - 2);
  return edgeSum / maxEdge;
}

/**
 * Detect basic shapes (simplified)
 */
function detectBasicShapes(imageData: ImageData): ExtractedShape[] {
  // This is a simplified shape detection
  // For production, you'd use more sophisticated edge detection and Hough transforms

  const shapes: ExtractedShape[] = [];
  const { width, height } = imageData;

  // Detect if image has circular elements (check edge distribution)
  const edgeDensity = calculateEdgeDensity(imageData);

  if (edgeDensity > 0.1) {
    // Has significant edges - likely complex shapes
    shapes.push({
      type: 'complex',
      bounds: { x: 0, y: 0, width, height },
      confidence: 0.7,
    });
  }

  return shapes;
}

/**
 * Suggest palette based on colors
 */
function suggestPalette(colors: ExtractedColor[], brightness: number): SigilPalette {
  if (colors.length === 0) return 'mono';

  const primary = colors[0];
  const { r, g, b } = primary.rgb;

  // Check for gold/warm tones
  if (r > 180 && g > 120 && g < 200 && b < 100) return 'gold';
  if (r > 200 && g < 100 && b < 100) return 'ember';

  // Check for cool/steel tones
  if (b > r && b > g) return 'steel';

  // Check for purple/void tones
  if (r > 100 && b > 100 && g < 100) return 'void';

  // Low saturation = mono
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 50) return 'mono';

  // Default based on brightness
  return brightness < 0.5 ? 'void' : 'gold';
}

/**
 * Suggest style based on visual analysis
 */
function suggestStyle(
  shapes: ExtractedShape[],
  edgeDensity: number,
  colors: ExtractedColor[]
): SigilStyle {
  // High edge density suggests complex patterns
  if (edgeDensity > 0.3) return 'circuit';

  // Check for organic colors (greens, earth tones)
  const hasOrganic = colors.some(c => {
    const name = c.name;
    return name === 'green' || name === 'yellow';
  });
  if (hasOrganic) return 'organic';

  // Check for dark/mystical colors
  const hasDark = colors.some(c => {
    const { r, g, b } = c.rgb;
    return (r + g + b) / 3 < 80;
  });
  if (hasDark) return 'gothic';

  // Default
  return edgeDensity < 0.15 ? 'runic' : 'gothic';
}

/**
 * Generate intention suggestions from image analysis
 */
function generateIntentions(
  colors: ExtractedColor[],
  brightness: number,
  edgeDensity: number
): string[] {
  const intentions: string[] = [];

  // Color-based intentions
  for (const color of colors.slice(0, 3)) {
    switch (color.name) {
      case 'red': intentions.push('passion', 'energy'); break;
      case 'orange': intentions.push('creativity', 'warmth'); break;
      case 'yellow': intentions.push('joy', 'clarity'); break;
      case 'green': intentions.push('growth', 'harmony'); break;
      case 'blue': intentions.push('calm', 'wisdom'); break;
      case 'purple': intentions.push('transformation', 'mystery'); break;
      case 'white': intentions.push('purity', 'clarity'); break;
      case 'black': intentions.push('protection', 'depth'); break;
    }
  }

  // Brightness-based
  if (brightness > 0.7) intentions.push('illumination', 'openness');
  if (brightness < 0.3) intentions.push('introspection', 'hidden power');

  // Complexity-based
  if (edgeDensity > 0.25) intentions.push('complexity', 'abundance');
  if (edgeDensity < 0.1) intentions.push('simplicity', 'focus');

  // Deduplicate and limit
  return [...new Set(intentions)].slice(0, 5);
}

/**
 * Create thumbnail from image file
 */
export async function createImageThumbnail(file: File, maxSize: number = 200): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      let width = img.width;
      let height = img.height;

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

      ctx.drawImage(img, 0, 0, width, height);

      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.8));
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image'));
    };

    img.src = url;
  });
}
