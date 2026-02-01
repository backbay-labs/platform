/**
 * Grid Snap Layout Algorithm
 *
 * Positions items on hex grid intersections radiating from center.
 * Items snap to grid points and fill outward in a spiral pattern,
 * creating clean, architectural views.
 */

export interface GridPosition {
  x: number;
  y: number;
  z: number;
  col: number;
  row: number;
}

export interface LayoutConfig {
  /** Spacing between grid points */
  spacing: number;
  /** Y offset for the layer (stacked sprawls) */
  layerY: number;
  /** Z base offset */
  baseZ: number;
  /** Center X position */
  centerX: number;
  /** Center Y position (base elevation above shelf) */
  centerY: number;
  /** Center Z position (depth) */
  centerZ: number;
}

const DEFAULT_CONFIG: LayoutConfig = {
  spacing: 2.5,
  layerY: 0,
  baseZ: 0,
  centerX: 0,
  centerY: 2, // Default above shelf
  centerZ: 0,
};

/**
 * Convert hex grid coordinates to world position.
 * Uses axial coordinates for hex grid with pointy-top orientation.
 */
function hexToWorld(
  col: number,
  row: number,
  config: LayoutConfig
): { x: number; z: number } {
  const { spacing, centerX, centerZ } = config;

  // Pointy-top hex grid conversion
  // x = spacing * sqrt(3) * (col + row/2)
  // z = spacing * 3/2 * row
  const sqrt3 = Math.sqrt(3);
  const x = centerX + spacing * sqrt3 * (col + row / 2);
  const z = centerZ + spacing * 1.5 * row;

  return { x, z };
}

/**
 * Generate hex grid positions in a spiral pattern from center.
 * Returns positions sorted by distance from center (ring by ring).
 */
function generateHexSpiral(count: number): Array<{ col: number; row: number }> {
  const positions: Array<{ col: number; row: number }> = [];

  // Center position
  positions.push({ col: 0, row: 0 });

  if (count <= 1) return positions.slice(0, count);

  // Generate rings around center
  let ring = 1;
  while (positions.length < count) {
    // Each ring has 6 * ring positions
    // Start at the "top-right" of the ring and go around

    // Direction vectors for hex grid (axial coordinates)
    // These trace around a ring counterclockwise
    const directions = [
      { dc: -1, dr: 0 }, // left
      { dc: -1, dr: 1 }, // bottom-left
      { dc: 0, dr: 1 }, // bottom-right
      { dc: 1, dr: 0 }, // right
      { dc: 1, dr: -1 }, // top-right
      { dc: 0, dr: -1 }, // top-left
    ];

    // Start position for this ring (top of ring)
    let col = ring;
    let row = -ring;

    // Traverse each of the 6 sides of the ring
    for (let side = 0; side < 6; side++) {
      const dir = directions[side];
      for (let step = 0; step < ring; step++) {
        positions.push({ col, row });
        if (positions.length >= count) break;
        col += dir.dc;
        row += dir.dr;
      }
      if (positions.length >= count) break;
    }

    ring++;
  }

  return positions.slice(0, count);
}

/**
 * Calculate grid-snap layout positions for items.
 *
 * @param itemIds - Array of item IDs to position
 * @param config - Layout configuration
 * @returns Map of item ID to grid position
 */
export function calculateGridSnapLayout(
  itemIds: string[],
  config: Partial<LayoutConfig> = {}
): Map<string, GridPosition> {
  const mergedConfig = { ...DEFAULT_CONFIG, ...config };
  const positions = new Map<string, GridPosition>();

  // Generate hex spiral positions
  const hexPositions = generateHexSpiral(itemIds.length);

  // Assign positions to items
  // Grid spreads in XZ plane at elevated Y (centerY + layerY)
  itemIds.forEach((id, index) => {
    const hex = hexPositions[index];
    const world = hexToWorld(hex.col, hex.row, mergedConfig);

    positions.set(id, {
      x: world.x,
      y: mergedConfig.centerY + mergedConfig.layerY,
      z: world.z + mergedConfig.baseZ,
      col: hex.col,
      row: hex.row,
    });
  });

  return positions;
}

/**
 * Get the nearest hex grid position to a world position.
 * Useful for drag-and-drop snapping.
 */
export function snapToGrid(
  worldX: number,
  worldZ: number,
  config: Partial<LayoutConfig> = {}
): { col: number; row: number; x: number; z: number } {
  const mergedConfig = { ...DEFAULT_CONFIG, ...config };
  const { spacing, centerX, centerZ } = mergedConfig;
  const sqrt3 = Math.sqrt(3);

  // Offset from center
  const dx = worldX - centerX;
  const dz = worldZ - centerZ;

  // Convert world to fractional hex coordinates
  const row = dz / (spacing * 1.5);
  const col = dx / (spacing * sqrt3) - row / 2;

  // Round to nearest hex
  const roundedCol = Math.round(col);
  const roundedRow = Math.round(row);

  // Cube coordinate rounding for better accuracy
  // Convert to cube coordinates
  const cx = col;
  const cy = -col - row;
  const cz = row;

  const rx = Math.round(cx);
  const ry = Math.round(cy);
  const rz = Math.round(cz);

  // Fix rounding errors
  const xDiff = Math.abs(rx - cx);
  const yDiff = Math.abs(ry - cy);
  const zDiff = Math.abs(rz - cz);

  let finalCol: number;
  let finalRow: number;

  if (xDiff > yDiff && xDiff > zDiff) {
    finalCol = -ry - rz;
    finalRow = rz;
  } else if (yDiff > zDiff) {
    finalCol = rx;
    finalRow = rz;
  } else {
    finalCol = rx;
    finalRow = -rx - ry;
  }

  // Convert back to world coordinates
  const snapped = hexToWorld(finalCol, finalRow, mergedConfig);

  return {
    col: finalCol,
    row: finalRow,
    x: snapped.x,
    z: snapped.z,
  };
}

/**
 * Calculate item positions for a sprawled cluster.
 * Layer stacking is handled by the SprawledItems component, not here.
 * This function places items in a hex grid at the base Y elevation.
 */
export function calculateSprawlPositions(
  itemIds: string[],
  _layerIndex: number,  // Layer offset handled by SprawledItems
  config: Partial<LayoutConfig> = {}
): Map<string, GridPosition> {
  // All layers use the same base layout
  // Layer stacking (Y offset) is applied by SprawledItems component
  const layerConfig: Partial<LayoutConfig> = {
    ...config,
    layerY: config.layerY ?? 0,  // No per-layer Y offset here
    baseZ: config.baseZ ?? 0,    // No Z offset between layers
  };

  return calculateGridSnapLayout(itemIds, layerConfig);
}

/**
 * Calculate animation delays for staggered item appearance.
 * Items further from center appear later.
 */
export function calculateStaggerDelays(
  positions: Map<string, GridPosition>,
  baseDelay: number = 30
): Map<string, number> {
  const delays = new Map<string, number>();

  positions.forEach((pos, id) => {
    // Distance from center in grid coordinates
    const distance = Math.max(Math.abs(pos.col), Math.abs(pos.row));
    delays.set(id, distance * baseDelay);
  });

  return delays;
}
