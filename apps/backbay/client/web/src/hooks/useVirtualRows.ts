'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

interface VirtualRange {
  start: number;
  end: number;
  totalHeight: number;
}

interface UseVirtualRowsOptions {
  containerRef: RefObject<HTMLElement | null>;
  itemCount: number;
  rowHeight: number;
  overscan?: number;
}

export function useVirtualRows({
  containerRef,
  itemCount,
  rowHeight,
  overscan = 6,
}: UseVirtualRowsOptions): VirtualRange {
  const [range, setRange] = useState<VirtualRange>({
    start: 0,
    end: 0,
    totalHeight: 0,
  });
  const rafRef = useRef<number | null>(null);

  const updateRange = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    const viewportHeight = container.clientHeight || 0;
    const scrollTop = container.scrollTop || 0;
    const safeCount = Math.max(itemCount, 0);
    const totalHeight = Math.max(safeCount * rowHeight, rowHeight);

    const start = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
    const end = Math.min(
      safeCount,
      Math.ceil((scrollTop + viewportHeight) / rowHeight) + overscan
    );

    setRange({ start, end, totalHeight });
  }, [containerRef, itemCount, overscan, rowHeight]);

  useEffect(() => {
    updateRange();
  }, [updateRange]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleScroll = () => {
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        updateRange();
      });
    };

    container.addEventListener('scroll', handleScroll, { passive: true });

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => updateRange());
      observer.observe(container);
    } else {
      window.addEventListener('resize', updateRange);
    }

    return () => {
      container.removeEventListener('scroll', handleScroll);
      if (observer) {
        observer.disconnect();
      } else {
        window.removeEventListener('resize', updateRange);
      }
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [containerRef, updateRange]);

  return range;
}
