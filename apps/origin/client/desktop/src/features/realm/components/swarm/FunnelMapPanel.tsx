/**
 * FunnelMapPanel - Canvas-based funnel visualization for episode convergence
 *
 * Renders fan-out/fan-in phases showing how parallel workers converge to merge targets.
 * Source nodes are colored by toolchain, with animated Bezier curves flowing to winners.
 */

import { useRef, useEffect, useCallback, useMemo, useState } from "react";
import type { SwarmEpisode, FunnelGroup, ExemplarTraceRef } from "@/types";

export interface FunnelMapPanelProps {
  /** Funnel groups to render */
  funnelGroups: FunnelGroup[];
  /** Episodes for cross-referencing */
  episodes: SwarmEpisode[];
  /** Current playhead position in ms */
  playheadMs: number;
  /** Exemplar traces for toolchain lookup */
  exemplars?: ExemplarTraceRef[];
  /** Additional CSS class */
  className?: string;
  /** Callback when a flow is selected */
  onFlowSelect?: (groupId: string | null) => void;
}

// Toolchain colors (oklch values)
const TOOLCHAIN_COLORS: Record<string, string> = {
  claude: "oklch(65% 0.15 280)", // purple
  codex: "oklch(65% 0.15 160)", // teal
  opencode: "oklch(65% 0.15 60)", // orange
  crush: "oklch(65% 0.15 330)", // pink
  unknown: "oklch(50% 0 0)", // gray
};

// Status colors
const STATUS_COLORS = {
  active: "oklch(65% 0.15 140)", // green
  pending: "oklch(55% 0.12 220)", // blue-gray
  winner: "oklch(75% 0.18 90)", // gold
  failed: "oklch(55% 0.15 25)", // red
};

// Visual constants
const SOURCE_NODE_RADIUS = 10;
const MERGE_NODE_RADIUS = 16;
const NODE_PADDING_Y = 24;
const LEFT_MARGIN = 60;
const RIGHT_MARGIN = 60;
const LABEL_FONT_SIZE = 9;
const FLOW_LINE_WIDTH = 2;
const DASH_PATTERN = [6, 4];
const ANIMATION_SPEED = 0.5;

interface NodePosition {
  x: number;
  y: number;
  radius: number;
}

interface SourceNode extends NodePosition {
  id: string;
  runId: string;
  toolchain: string;
  groupId: string;
  isExemplar: boolean;
}

interface MergeNode extends NodePosition {
  id: string;
  groupId: string;
  memberCount: number;
  hasWinner: boolean;
}

interface FlowConnection {
  id: string;
  source: SourceNode;
  merge: MergeNode;
  isExemplar: boolean;
}

interface Layout {
  sources: SourceNode[];
  merges: MergeNode[];
  connections: FlowConnection[];
}

interface HitBox {
  id: string;
  x: number;
  y: number;
  radius: number;
  type: "source" | "merge";
}

export function FunnelMapPanel({
  funnelGroups,
  episodes,
  playheadMs,
  exemplars = [],
  className = "",
  onFlowSelect,
}: FunnelMapPanelProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(0);
  const dashOffsetRef = useRef<number>(0);
  const hitBoxesRef = useRef<HitBox[]>([]);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);

  // Track previous data for dirty checking to avoid unnecessary redraws
  const prevDataRef = useRef<{
    funnelGroupIds: string;
    playheadMs: number;
    hoveredId: string | null;
    selectedGroupId: string | null;
    width: number;
    height: number;
  } | null>(null);

  // Build exemplar lookup map
  const exemplarMap = useMemo(() => {
    const map = new Map<string, ExemplarTraceRef>();
    for (const ex of exemplars) {
      map.set(ex.runId, ex);
    }
    return map;
  }, [exemplars]);

  // Compute layout from funnel groups
  const layout = useMemo((): Layout => {
    const sources: SourceNode[] = [];
    const merges: MergeNode[] = [];
    const connections: FlowConnection[] = [];

    if (funnelGroups.length === 0) {
      return { sources, merges, connections };
    }

    // Sort groups by start time
    const sortedGroups = [...funnelGroups].sort((a, b) => a.startMs - b.startMs);

    // Calculate positions for each group's merge point
    const groupCount = sortedGroups.length;
    const mergeSpacing = groupCount > 1 ? 1 / (groupCount + 1) : 0.5;

    sortedGroups.forEach((group, groupIndex) => {
      const mergeY = (groupIndex + 1) * mergeSpacing;

      // Create merge node
      const mergeNode: MergeNode = {
        id: `merge-${group.id}`,
        groupId: group.id,
        x: 1, // normalized, will be scaled
        y: mergeY,
        radius: MERGE_NODE_RADIUS,
        memberCount: group.memberCount,
        hasWinner: group.exemplarIds.length > 0,
      };
      merges.push(mergeNode);

      // Create source nodes for each member
      const memberCount = group.memberRunIds.length;
      const sourceSpacing = memberCount > 1 ? 0.8 / (memberCount + 1) : 0.4;
      const sourceStartY = mergeY - (memberCount - 1) * sourceSpacing * 0.5;

      group.memberRunIds.forEach((runId, memberIndex) => {
        const exemplar = exemplarMap.get(runId);
        const toolchain = exemplar?.toolchain ?? "unknown";
        const isExemplar = group.exemplarIds.includes(runId);

        const sourceY = memberCount > 1
          ? sourceStartY + memberIndex * sourceSpacing
          : mergeY;

        const sourceNode: SourceNode = {
          id: `source-${group.id}-${runId}`,
          runId,
          toolchain,
          groupId: group.id,
          x: 0, // normalized, will be scaled
          y: Math.max(0.05, Math.min(0.95, sourceY)),
          radius: SOURCE_NODE_RADIUS,
          isExemplar,
        };
        sources.push(sourceNode);

        // Create connection
        connections.push({
          id: `flow-${group.id}-${runId}`,
          source: sourceNode,
          merge: mergeNode,
          isExemplar,
        });
      });
    });

    return { sources, merges, connections };
  }, [funnelGroups, exemplarMap]);

  // Get toolchain color
  const getToolchainColor = useCallback((toolchain: string): string => {
    return TOOLCHAIN_COLORS[toolchain.toLowerCase()] ?? TOOLCHAIN_COLORS.unknown;
  }, []);

  // Draw the canvas
  const draw = useCallback(
    (dashOffset: number, forceFullRedraw = false) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const ctx = ctxRef.current ?? canvas.getContext("2d");
      if (!ctx) return;
      ctxRef.current = ctx;

      // Get device pixel ratio for retina displays
      const dpr = window.devicePixelRatio || 1;
      const rect = container.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;

      // Check if data has changed (dirty checking for performance)
      // Use ID-based comparison since array references change on each render
      const currentGroupIds = funnelGroups.map(g => g.id).join(',');
      const dataChanged = forceFullRedraw ||
        !prevDataRef.current ||
        prevDataRef.current.funnelGroupIds !== currentGroupIds ||
        prevDataRef.current.hoveredId !== hoveredId ||
        prevDataRef.current.selectedGroupId !== selectedGroupId ||
        prevDataRef.current.width !== width ||
        prevDataRef.current.height !== height;

      // Only perform full redraw if data changed, otherwise just update animations
      const needsCanvasResize = !prevDataRef.current ||
        prevDataRef.current.width !== width ||
        prevDataRef.current.height !== height;

      if (needsCanvasResize) {
        // Set canvas size accounting for DPR
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      // Update prev data ref
      prevDataRef.current = { funnelGroupIds: currentGroupIds, playheadMs, hoveredId, selectedGroupId, width, height };

      // Clear with semi-transparent background
      ctx.fillStyle = "rgba(10, 10, 15, 0.95)";
      ctx.fillRect(0, 0, width, height);

      // Draw subtle grid pattern
      drawGrid(ctx, width, height);

      // Calculate drawable area
      const drawableWidth = width - LEFT_MARGIN - RIGHT_MARGIN;
      const drawableHeight = height - NODE_PADDING_Y * 2;

      // Reset hit boxes
      hitBoxesRef.current = [];

      // Draw connections (flows)
      for (const conn of layout.connections) {
        const sourceX = LEFT_MARGIN + conn.source.x * drawableWidth;
        const sourceY = NODE_PADDING_Y + conn.source.y * drawableHeight;
        const mergeX = LEFT_MARGIN + conn.merge.x * drawableWidth;
        const mergeY = NODE_PADDING_Y + conn.merge.y * drawableHeight;

        const isHighlighted =
          hoveredId === conn.source.id ||
          hoveredId === conn.merge.id ||
          selectedGroupId === conn.source.groupId;

        drawBezierFlow(
          ctx,
          sourceX,
          sourceY,
          mergeX,
          mergeY,
          getToolchainColor(conn.source.toolchain),
          conn.isExemplar,
          isHighlighted,
          dashOffset
        );
      }

      // Draw source nodes
      for (const source of layout.sources) {
        const x = LEFT_MARGIN + source.x * drawableWidth;
        const y = NODE_PADDING_Y + source.y * drawableHeight;

        const isHighlighted =
          hoveredId === source.id || selectedGroupId === source.groupId;

        drawSourceNode(
          ctx,
          x,
          y,
          source.radius,
          getToolchainColor(source.toolchain),
          source.isExemplar,
          isHighlighted
        );

        // Store hit box
        hitBoxesRef.current.push({
          id: source.id,
          x,
          y,
          radius: source.radius + 4,
          type: "source",
        });

        // Draw toolchain label
        ctx.font = `${LABEL_FONT_SIZE}px 'JetBrains Mono', monospace`;
        ctx.fillStyle = isHighlighted
          ? "rgba(255, 255, 255, 0.9)"
          : "rgba(255, 255, 255, 0.5)";
        ctx.textAlign = "right";
        ctx.fillText(source.toolchain, x - source.radius - 6, y + 3);
      }

      // Draw merge nodes
      for (const merge of layout.merges) {
        const x = LEFT_MARGIN + merge.x * drawableWidth;
        const y = NODE_PADDING_Y + merge.y * drawableHeight;

        const isHighlighted =
          hoveredId === merge.id || selectedGroupId === merge.groupId;

        drawMergeNode(
          ctx,
          x,
          y,
          merge.radius,
          merge.hasWinner,
          isHighlighted,
          dashOffset
        );

        // Store hit box
        hitBoxesRef.current.push({
          id: merge.id,
          x,
          y,
          radius: merge.radius + 4,
          type: "merge",
        });

        // Draw member count label
        ctx.font = `bold ${LABEL_FONT_SIZE + 1}px 'JetBrains Mono', monospace`;
        ctx.fillStyle = merge.hasWinner
          ? STATUS_COLORS.winner
          : "rgba(255, 255, 255, 0.8)";
        ctx.textAlign = "center";
        ctx.fillText(merge.memberCount.toString(), x, y + 4);

        // Draw "winner" label if has exemplar
        if (merge.hasWinner) {
          ctx.font = `${LABEL_FONT_SIZE}px 'JetBrains Mono', monospace`;
          ctx.fillStyle = STATUS_COLORS.winner;
          ctx.textAlign = "left";
          ctx.fillText("winner", x + merge.radius + 6, y + 3);
        }
      }

      // Draw header
      drawHeader(ctx, width);

      // Draw legend
      drawLegend(ctx, height);
    },
    [layout, hoveredId, selectedGroupId, getToolchainColor]
  );

  // Draw subtle grid pattern
  const drawGrid = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number) => {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.03)";
      ctx.lineWidth = 1;

      // Vertical lines
      for (let x = LEFT_MARGIN; x < width - RIGHT_MARGIN; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }

      // Horizontal lines
      for (let y = NODE_PADDING_Y; y < height - NODE_PADDING_Y; y += 30) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
    },
    []
  );

  // Draw Bezier flow connection
  const drawBezierFlow = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      color: string,
      isExemplar: boolean,
      isHighlighted: boolean,
      dashOffset: number
    ) => {
      // Calculate control points for smooth curve
      const midX = (x1 + x2) / 2;
      const cp1x = midX;
      const cp1y = y1;
      const cp2x = midX;
      const cp2y = y2;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x2, y2);

      // Set line style
      ctx.strokeStyle = color;
      ctx.lineWidth = isExemplar ? FLOW_LINE_WIDTH + 1 : FLOW_LINE_WIDTH;
      ctx.globalAlpha = isHighlighted ? 0.9 : isExemplar ? 0.7 : 0.4;

      // Animated dashed line
      ctx.setLineDash(DASH_PATTERN);
      ctx.lineDashOffset = -dashOffset;
      ctx.stroke();

      // Add glow for exemplar flows
      if (isExemplar || isHighlighted) {
        ctx.shadowColor = color;
        ctx.shadowBlur = isHighlighted ? 12 : 8;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    },
    []
  );

  // Draw source node (circle)
  const drawSourceNode = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      radius: number,
      color: string,
      isExemplar: boolean,
      isHighlighted: boolean
    ) => {
      // Outer glow for exemplars/highlighted
      if (isExemplar || isHighlighted) {
        ctx.beginPath();
        ctx.arc(x, y, radius + 4, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.2;
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Main circle
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.globalAlpha = isHighlighted ? 1 : 0.8;
      ctx.fill();
      ctx.globalAlpha = 1;

      // Border
      ctx.strokeStyle = isExemplar
        ? STATUS_COLORS.winner
        : "rgba(255, 255, 255, 0.3)";
      ctx.lineWidth = isExemplar ? 2 : 1;
      ctx.stroke();

      // Inner highlight
      ctx.beginPath();
      ctx.arc(x - radius * 0.25, y - radius * 0.25, radius * 0.3, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.3)";
      ctx.fill();
    },
    []
  );

  // Draw merge node (larger circle with winner indication)
  const drawMergeNode = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      radius: number,
      hasWinner: boolean,
      isHighlighted: boolean,
      dashOffset: number
    ) => {
      // Outer animated ring for highlighted
      if (isHighlighted) {
        ctx.beginPath();
        ctx.arc(x, y, radius + 6, 0, Math.PI * 2);
        ctx.strokeStyle = hasWinner ? STATUS_COLORS.winner : "rgba(255, 255, 255, 0.4)";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.lineDashOffset = dashOffset;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Glow for winner
      if (hasWinner) {
        ctx.shadowColor = STATUS_COLORS.winner;
        ctx.shadowBlur = isHighlighted ? 16 : 10;
      }

      // Main circle background
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = hasWinner
        ? "rgba(100, 80, 40, 0.9)"
        : "rgba(30, 30, 40, 0.9)";
      ctx.fill();
      ctx.shadowBlur = 0;

      // Border
      ctx.strokeStyle = hasWinner
        ? STATUS_COLORS.winner
        : "rgba(255, 255, 255, 0.2)";
      ctx.lineWidth = hasWinner ? 2 : 1;
      ctx.stroke();

      // Winner star indicator
      if (hasWinner) {
        drawStar(ctx, x, y - radius - 8, 5, 4);
      }
    },
    []
  );

  // Draw small star shape
  const drawStar = useCallback(
    (ctx: CanvasRenderingContext2D, x: number, y: number, outerRadius: number, innerRadius: number) => {
      ctx.beginPath();
      const points = 5;
      for (let i = 0; i < points * 2; i++) {
        const radius = i % 2 === 0 ? outerRadius : innerRadius;
        const angle = (i * Math.PI) / points - Math.PI / 2;
        const px = x + Math.cos(angle) * radius;
        const py = y + Math.sin(angle) * radius;
        if (i === 0) {
          ctx.moveTo(px, py);
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.closePath();
      ctx.fillStyle = STATUS_COLORS.winner;
      ctx.fill();
    },
    []
  );

  // Draw header
  const drawHeader = useCallback(
    (ctx: CanvasRenderingContext2D, width: number) => {
      ctx.font = "bold 11px 'JetBrains Mono', monospace";
      ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
      ctx.textAlign = "left";
      ctx.fillText("FUNNEL MAP", 12, 18);

      // Summary stats
      const groupCount = funnelGroups.length;
      const totalMembers = funnelGroups.reduce((sum, g) => sum + g.memberCount, 0);
      const winnerCount = funnelGroups.filter((g) => g.exemplarIds.length > 0).length;

      ctx.font = "10px 'JetBrains Mono', monospace";
      ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
      ctx.textAlign = "right";
      ctx.fillText(
        `${groupCount} groups / ${totalMembers} workers / ${winnerCount} winners`,
        width - 12,
        18
      );
    },
    [funnelGroups]
  );

  // Draw legend
  const drawLegend = useCallback(
    (ctx: CanvasRenderingContext2D, height: number) => {
      const legendX = 12;
      let legendY = height - 12;

      ctx.font = `${LABEL_FONT_SIZE}px 'JetBrains Mono', monospace`;
      ctx.textAlign = "left";

      // Draw toolchain colors
      const toolchains = ["claude", "codex", "opencode", "crush"];
      toolchains.reverse().forEach((tc) => {
        ctx.beginPath();
        ctx.arc(legendX + 4, legendY - 3, 4, 0, Math.PI * 2);
        ctx.fillStyle = TOOLCHAIN_COLORS[tc];
        ctx.fill();

        ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
        ctx.fillText(tc, legendX + 14, legendY);

        legendY -= 14;
      });
    },
    []
  );

  // Handle mouse move for hover effects
  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      // Check hit boxes
      let foundId: string | null = null;
      for (const hitBox of hitBoxesRef.current) {
        const dx = x - hitBox.x;
        const dy = y - hitBox.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance <= hitBox.radius) {
          foundId = hitBox.id;
          break;
        }
      }

      setHoveredId(foundId);
      canvas.style.cursor = foundId ? "pointer" : "default";
    },
    []
  );

  // Handle click for selection
  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      // Check hit boxes
      for (let i = 0; i < hitBoxesRef.current.length; i++) {
        const hitBox = hitBoxesRef.current[i];
        const dx = x - hitBox.x;
        const dy = y - hitBox.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        if (distance <= hitBox.radius) {
          // Find the group ID from the hit box
          const sourceNode = layout.sources.find((s) => s.id === hitBox.id);
          const mergeNode = layout.merges.find((m) => m.id === hitBox.id);
          const groupId = sourceNode?.groupId ?? mergeNode?.groupId ?? null;

          // Toggle selection
          const newSelection = groupId === selectedGroupId ? null : groupId;
          setSelectedGroupId(newSelection);
          setFocusedIndex(i);
          onFlowSelect?.(newSelection);
          return;
        }
      }

      // Clicked empty space - deselect
      setSelectedGroupId(null);
      setFocusedIndex(-1);
      onFlowSelect?.(null);
    },
    [layout, selectedGroupId, onFlowSelect]
  );

  // Handle keyboard navigation for accessibility
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLCanvasElement>) => {
      const hitBoxes = hitBoxesRef.current;
      if (hitBoxes.length === 0) return;

      switch (e.key) {
        case "Tab": {
          // Move focus to next/previous node
          e.preventDefault();
          const direction = e.shiftKey ? -1 : 1;
          const nextIndex = focusedIndex === -1
            ? 0
            : (focusedIndex + direction + hitBoxes.length) % hitBoxes.length;
          setFocusedIndex(nextIndex);

          // Update hover state to show focus
          const hitBox = hitBoxes[nextIndex];
          if (hitBox) {
            setHoveredId(hitBox.id);
          }
          break;
        }
        case "Enter":
        case " ": {
          // Select the focused node
          e.preventDefault();
          if (focusedIndex >= 0 && focusedIndex < hitBoxes.length) {
            const hitBox = hitBoxes[focusedIndex];
            const sourceNode = layout.sources.find((s) => s.id === hitBox.id);
            const mergeNode = layout.merges.find((m) => m.id === hitBox.id);
            const groupId = sourceNode?.groupId ?? mergeNode?.groupId ?? null;

            const newSelection = groupId === selectedGroupId ? null : groupId;
            setSelectedGroupId(newSelection);
            onFlowSelect?.(newSelection);
          }
          break;
        }
        case "Escape": {
          // Clear selection and focus
          e.preventDefault();
          setSelectedGroupId(null);
          setFocusedIndex(-1);
          setHoveredId(null);
          onFlowSelect?.(null);
          break;
        }
        case "ArrowRight":
        case "ArrowDown": {
          // Move to next node
          e.preventDefault();
          const nextIndex = focusedIndex === -1
            ? 0
            : (focusedIndex + 1) % hitBoxes.length;
          setFocusedIndex(nextIndex);
          const hitBox = hitBoxes[nextIndex];
          if (hitBox) {
            setHoveredId(hitBox.id);
          }
          break;
        }
        case "ArrowLeft":
        case "ArrowUp": {
          // Move to previous node
          e.preventDefault();
          const prevIndex = focusedIndex === -1
            ? hitBoxes.length - 1
            : (focusedIndex - 1 + hitBoxes.length) % hitBoxes.length;
          setFocusedIndex(prevIndex);
          const hitBox = hitBoxes[prevIndex];
          if (hitBox) {
            setHoveredId(hitBox.id);
          }
          break;
        }
      }
    },
    [focusedIndex, layout, selectedGroupId, onFlowSelect]
  );

  // Clear focus state when mouse leaves
  const handleMouseLeave = useCallback(() => {
    setHoveredId(null);
    // Don't clear focusedIndex - keep keyboard navigation state
  }, []);

  // Animation loop
  useEffect(() => {
    let isRunning = true;

    const animate = () => {
      if (!isRunning) return;
      draw(dashOffsetRef.current);
      dashOffsetRef.current = (dashOffsetRef.current + ANIMATION_SPEED) % 20;
      animationRef.current = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      isRunning = false;
      cancelAnimationFrame(animationRef.current);
      // Clear canvas context ref on unmount
      ctxRef.current = null;
      // Reset prev data ref
      prevDataRef.current = null;
    };
  }, [draw]);

  // Handle resize
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(() => {
      // Force full redraw on resize
      draw(dashOffsetRef.current, true);
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [draw]);

  // Empty state
  if (funnelGroups.length === 0) {
    return (
      <div className={`funnel-map ${className}`}>
        <div className="funnel-map__empty">
          <span className="funnel-map__empty-text">No funnel groups</span>
        </div>
        <style>{styles}</style>
      </div>
    );
  }

  return (
    <div ref={containerRef} className={`funnel-map ${className}`}>
      <canvas
        ref={canvasRef}
        className="funnel-map__canvas"
        tabIndex={0}
        role="img"
        aria-label={`Funnel map visualization with ${funnelGroups.length} groups. Use arrow keys to navigate nodes, Enter to select.`}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
      />
      <style>{styles}</style>
    </div>
  );
}

const styles = `
  .funnel-map {
    position: absolute;
    bottom: 16px;
    left: 16px;
    right: 16px;
    height: 120px;
    z-index: 5;
    border-radius: 12px;
    overflow: hidden;
    border: 1px solid var(--swarm-border, rgba(255, 255, 255, 0.06));
    backdrop-filter: blur(8px);
  }

  .funnel-map__canvas {
    display: block;
    width: 100%;
    height: 100%;
    outline: none;
  }

  .funnel-map__canvas:focus {
    outline: 2px solid var(--swarm-accent, oklch(65% 0.15 280));
    outline-offset: -2px;
  }

  .funnel-map__canvas:focus:not(:focus-visible) {
    outline: none;
  }

  .funnel-map__canvas:focus-visible {
    outline: 2px solid var(--swarm-accent, oklch(65% 0.15 280));
    outline-offset: -2px;
  }

  .funnel-map__empty {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 100%;
    background: rgba(10, 10, 15, 0.95);
  }

  .funnel-map__empty-text {
    font-size: 11px;
    font-family: 'JetBrains Mono', monospace;
    color: var(--swarm-text-muted, #8b8b9e);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
`;

export default FunnelMapPanel;
