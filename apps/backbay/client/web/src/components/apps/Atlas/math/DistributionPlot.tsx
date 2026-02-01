'use client';

/**
 * DistributionPlot - 2D/3D probability distribution visualization
 *
 * Shows bell curves, histograms, CDFs with smooth parameter morphing.
 */

import { useMemo } from 'react';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import { normalCDF as standardNormalCDF, normalPDF as standardNormalPDF } from './utils';

interface DistributionPlotProps {
  /** Distribution type */
  type: 'normal' | 'lognormal' | 'histogram';
  /** Mean */
  mean: number;
  /** Standard deviation */
  stdDev: number;
  /** Raw data for histogram */
  data?: number[];
  /** Number of bins for histogram */
  bins?: number;
  /** Show CDF overlay */
  showCDF?: boolean;
  /** Color for distribution */
  color?: string;
  /** Fill under curve */
  filled?: boolean;
}

// Normal PDF with arbitrary mean and stdDev (wraps standard normal)
function normalPDF(x: number, mean: number, stdDev: number): number {
  const z = (x - mean) / stdDev;
  return standardNormalPDF(z) / stdDev;
}

// Normal CDF with arbitrary mean and stdDev (wraps standard normal)
function normalCDF(x: number, mean: number, stdDev: number): number {
  const z = (x - mean) / stdDev;
  return standardNormalCDF(z);
}

// Log-normal PDF
function lognormalPDF(x: number, mean: number, stdDev: number): number {
  if (x <= 0) return 0;
  const mu = Math.log(mean * mean / Math.sqrt(stdDev * stdDev + mean * mean));
  const sigma = Math.sqrt(Math.log(1 + (stdDev * stdDev) / (mean * mean)));
  const coefficient = 1 / (x * sigma * Math.sqrt(2 * Math.PI));
  const exponent = -Math.pow(Math.log(x) - mu, 2) / (2 * sigma * sigma);
  return coefficient * Math.exp(exponent);
}

export function DistributionPlot({
  type,
  mean,
  stdDev,
  data = [],
  bins = 30,
  showCDF = false,
  color = '#3498db',
  filled = true,
}: DistributionPlotProps) {
  const { pdfPoints, cdfPoints, fillPoints, histogramBars } = useMemo(() => {
    const pdfPoints: THREE.Vector3[] = [];
    const cdfPoints: THREE.Vector3[] = [];
    const fillPoints: THREE.Vector3[] = [];
    const histogramBars: { x: number; height: number; width: number }[] = [];

    if (type === 'histogram' && data.length > 0) {
      // Histogram from data
      const min = Math.min(...data);
      const max = Math.max(...data);
      const range = max - min || 1;
      const binWidth = range / bins;
      const counts = new Array(bins).fill(0);

      data.forEach(v => {
        const binIdx = Math.min(bins - 1, Math.floor((v - min) / binWidth));
        counts[binIdx]++;
      });

      const maxCount = Math.max(...counts);

      counts.forEach((count, idx) => {
        const x = min + (idx + 0.5) * binWidth;
        const height = count / maxCount;
        histogramBars.push({
          x: ((x - mean) / (stdDev * 4)) * 4, // Normalize to -2 to 2 range
          height: height * 2,
          width: (binWidth / (stdDev * 4)) * 4,
        });
      });
    } else {
      // Analytical distribution
      const numPoints = 100;
      const xMin = mean - 4 * stdDev;
      const xMax = mean + 4 * stdDev;
      const xRange = xMax - xMin;

      const pdfFn = type === 'lognormal' ? lognormalPDF : normalPDF;

      // Find max PDF for scaling
      let maxPdf = 0;
      for (let i = 0; i <= numPoints; i++) {
        const x = xMin + (i / numPoints) * xRange;
        maxPdf = Math.max(maxPdf, pdfFn(x, mean, stdDev));
      }

      // Generate points
      for (let i = 0; i <= numPoints; i++) {
        const t = i / numPoints;
        const x = xMin + t * xRange;
        const normalizedX = (t - 0.5) * 4; // -2 to 2

        // PDF
        const pdfValue = pdfFn(x, mean, stdDev);
        const normalizedPdf = (pdfValue / maxPdf) * 2; // 0 to 2
        pdfPoints.push(new THREE.Vector3(normalizedX, normalizedPdf, 0));

        // CDF
        if (showCDF && type === 'normal') {
          const cdfValue = normalCDF(x, mean, stdDev);
          cdfPoints.push(new THREE.Vector3(normalizedX, cdfValue * 2 - 1, 0.1));
        }
      }

      // Fill points (for area under curve)
      if (filled) {
        fillPoints.push(new THREE.Vector3(-2, 0, 0));
        pdfPoints.forEach(p => fillPoints.push(p.clone()));
        fillPoints.push(new THREE.Vector3(2, 0, 0));
      }
    }

    return { pdfPoints, cdfPoints, fillPoints, histogramBars };
  }, [type, mean, stdDev, data, bins, showCDF, filled]);

  return (
    <group>
      {/* Histogram bars */}
      {histogramBars.map((bar, idx) => (
        <mesh key={idx} position={[bar.x, bar.height / 2, 0]}>
          <boxGeometry args={[bar.width * 0.9, bar.height, 0.1]} />
          <meshStandardMaterial color={color} opacity={0.7} transparent />
        </mesh>
      ))}

      {/* PDF curve */}
      {pdfPoints.length > 1 && (
        <Line
          points={pdfPoints}
          color={color}
          lineWidth={2}
        />
      )}

      {/* CDF curve */}
      {cdfPoints.length > 1 && (
        <Line
          points={cdfPoints}
          color="#9b59b6"
          lineWidth={1.5}
          dashed
          dashScale={0.5}
        />
      )}

      {/* Fill under curve */}
      {filled && fillPoints.length > 2 && (
        <mesh>
          <shapeGeometry args={[new THREE.Shape(fillPoints.map(p => new THREE.Vector2(p.x, p.y)))]} />
          <meshBasicMaterial color={color} opacity={0.2} transparent side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Grid and axes */}
      <gridHelper args={[4, 8, '#333', '#222']} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.05]} />

      {/* X-axis */}
      <Line
        points={[new THREE.Vector3(-2, 0, 0), new THREE.Vector3(2, 0, 0)]}
        color="#555"
        lineWidth={1}
      />

      {/* Y-axis */}
      <Line
        points={[new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 2.5, 0)]}
        color="#555"
        lineWidth={1}
      />

      {/* Mean indicator */}
      <mesh position={[0, -0.1, 0]}>
        <coneGeometry args={[0.05, 0.1, 3]} />
        <meshBasicMaterial color="#d4a84b" />
      </mesh>
    </group>
  );
}

export default DistributionPlot;
