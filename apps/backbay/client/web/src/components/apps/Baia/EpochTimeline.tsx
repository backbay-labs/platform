'use client';

/**
 * EpochTimeline Component
 * Calendar/timeline selector for viewing historical epochs (time travel)
 */

import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { useEpochContext } from '@/lib/epoch/EpochThemeProvider';
import type { EpochState } from '@/lib/epoch';

interface EpochHistoryEntry {
  date: string;
  epoch: EpochState;
}

interface EpochTimelineProps {
  /** Custom className */
  className?: string;
  /** Number of days to show */
  daysToShow?: number;
  /** API base URL for fetching history */
  apiBaseUrl?: string;
}

/**
 * Fetch epoch history from API
 */
async function fetchEpochHistory(
  baseUrl: string,
  days: number
): Promise<EpochHistoryEntry[]> {
  try {
    const response = await fetch(`${baseUrl}/api/v1/epoch/history?days=${days}`);
    if (!response.ok) throw new Error('Failed to fetch epoch history');

    const data = await response.json();
    return data.data?.history ?? [];
  } catch (error) {
    console.error('[EpochTimeline] Failed to fetch history:', error);
    return [];
  }
}

/**
 * Fetch epoch for a specific date
 */
async function fetchEpochForDate(
  baseUrl: string,
  date: string
): Promise<EpochState | null> {
  try {
    const response = await fetch(`${baseUrl}/api/v1/epoch/at/${date}`);
    if (!response.ok) {
      if (response.status === 404) return null;
      throw new Error('Failed to fetch epoch');
    }

    const data = await response.json();
    return data.data ?? null;
  } catch (error) {
    console.error('[EpochTimeline] Failed to fetch epoch for date:', error);
    return null;
  }
}

/**
 * Format date for display
 */
function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Get calendar days for timeline view
 */
function getCalendarDays(daysToShow: number): string[] {
  const days: string[] = [];
  const today = new Date();

  for (let i = daysToShow - 1; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(date.getDate() - i);
    days.push(date.toISOString().split('T')[0]);
  }

  return days;
}

/**
 * Day cell component
 */
function DayCell({
  date,
  epoch,
  isSelected,
  isToday,
  onClick,
}: {
  date: string;
  epoch: EpochState | null;
  isSelected: boolean;
  isToday: boolean;
  onClick: () => void;
}) {
  const dayNum = new Date(date).getDate();

  return (
    <button
      onClick={onClick}
      disabled={!epoch}
      style={{
        width: '40px',
        height: '40px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: isSelected
          ? 'var(--epoch-primary)'
          : epoch
            ? 'var(--epoch-secondary)'
            : 'var(--epoch-void)',
        color: isSelected
          ? 'var(--epoch-void)'
          : epoch
            ? 'var(--epoch-primary)'
            : 'var(--epoch-secondary)',
        border: isToday
          ? '2px solid var(--epoch-accent)'
          : '1px solid var(--epoch-secondary)',
        borderRadius: '8px',
        cursor: epoch ? 'pointer' : 'not-allowed',
        opacity: epoch ? 1 : 0.4,
        transition: 'all var(--epoch-duration) var(--epoch-easing)',
        position: 'relative',
      }}
      title={epoch ? `${formatDate(date)} - ${epoch.epoch_name}` : 'No data'}
    >
      <span style={{ fontWeight: isToday ? 'bold' : 'normal', fontSize: '0.875em' }}>
        {dayNum}
      </span>
      {epoch && (
        <div
          style={{
            width: '6px',
            height: '6px',
            borderRadius: '50%',
            background: epoch.palette.primary,
            marginTop: '2px',
          }}
        />
      )}
    </button>
  );
}

/**
 * Epoch preview card
 */
function EpochPreview({ epoch }: { epoch: EpochState }) {
  return (
    <div
      style={{
        padding: '12px',
        background: epoch.palette.void,
        borderRadius: '8px',
        border: `1px solid ${epoch.palette.secondary}`,
        transition: 'all var(--epoch-duration) var(--epoch-easing)',
      }}
    >
      <div
        style={{
          fontFamily: 'var(--epoch-font-display)',
          fontSize: '1.2em',
          fontWeight: 'bold',
          color: epoch.palette.primary,
          marginBottom: '8px',
        }}
      >
        {epoch.epoch_name}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: '8px',
          fontSize: '0.875em',
          color: epoch.palette.primary,
          opacity: 0.8,
        }}
      >
        <div>Day {epoch.epoch_day}/{epoch.epoch_total_days}</div>
        <div>Energy: {(epoch.mood.energy * 100).toFixed(0)}%</div>
        <div>Tempo: {Math.round(epoch.mood.tempo_bpm)} BPM</div>
        <div>Lunar: {(epoch.signals.lunar_phase * 100).toFixed(0)}%</div>
      </div>

      {/* Palette preview */}
      <div
        style={{
          display: 'flex',
          gap: '4px',
          marginTop: '8px',
        }}
      >
        {Object.values(epoch.palette).map((color, i) => (
          <div
            key={i}
            style={{
              width: '20px',
              height: '20px',
              background: color,
              borderRadius: '4px',
              border: `1px solid ${epoch.palette.secondary}`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

export function EpochTimeline({
  className = '',
  daysToShow = 14,
  apiBaseUrl = '',
}: EpochTimelineProps) {
  const { epoch: currentEpoch, travelTo, returnToNow, isTimeTraveling } = useEpochContext();

  const [history, setHistory] = useState<Map<string, EpochState>>(new Map());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [previewEpoch, setPreviewEpoch] = useState<EpochState | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const calendarDays = useMemo(() => getCalendarDays(daysToShow), [daysToShow]);
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  // Fetch history on mount
  useEffect(() => {
    async function loadHistory() {
      setIsLoading(true);
      const historyData = await fetchEpochHistory(apiBaseUrl, daysToShow);

      const historyMap = new Map<string, EpochState>();
      historyData.forEach(({ date, epoch }) => {
        historyMap.set(date, epoch);
      });

      // Ensure today's epoch is included
      if (!historyMap.has(todayStr)) {
        historyMap.set(todayStr, currentEpoch);
      }

      setHistory(historyMap);
      setIsLoading(false);
    }

    loadHistory();
  }, [apiBaseUrl, daysToShow, todayStr, currentEpoch]);

  // Handle day selection
  const handleDayClick = useCallback(
    async (date: string) => {
      if (date === todayStr) {
        // Return to current time
        setSelectedDate(null);
        setPreviewEpoch(null);
        if (isTimeTraveling) {
          returnToNow();
        }
        return;
      }

      setSelectedDate(date);

      // Get epoch from history or fetch
      let epochForDate = history.get(date);

      if (!epochForDate && apiBaseUrl) {
        setIsLoading(true);
        epochForDate = (await fetchEpochForDate(apiBaseUrl, date)) ?? undefined;
        setIsLoading(false);

        if (epochForDate) {
          setHistory((prev) => new Map(prev).set(date, epochForDate!));
        }
      }

      if (epochForDate) {
        setPreviewEpoch(epochForDate);
      }
    },
    [todayStr, history, apiBaseUrl, isTimeTraveling, returnToNow]
  );

  // Handle time travel
  const handleTravelTo = useCallback(() => {
    if (previewEpoch) {
      travelTo(previewEpoch);
    }
  }, [previewEpoch, travelTo]);

  const containerStyle: React.CSSProperties = useMemo(
    () => ({
      display: 'flex',
      flexDirection: 'column',
      gap: '16px',
      padding: '16px',
      background: 'var(--epoch-void)',
      border: '1px solid var(--epoch-secondary)',
      borderRadius: '12px',
      fontFamily: 'var(--epoch-font-family)',
      color: 'var(--epoch-primary)',
    }),
    []
  );

  return (
    <div className={`epoch-timeline ${className}`} style={containerStyle}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div
          style={{
            fontFamily: 'var(--epoch-font-display)',
            fontSize: '1.2em',
            fontWeight: 'bold',
          }}
        >
          Time Travel
        </div>
        {isTimeTraveling && (
          <button
            onClick={returnToNow}
            style={{
              padding: '6px 12px',
              background: 'var(--epoch-accent)',
              color: 'var(--epoch-void)',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontWeight: 'bold',
              fontSize: '0.875em',
            }}
          >
            Return to Now
          </button>
        )}
      </div>

      {/* Calendar grid */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '8px',
          justifyContent: 'center',
        }}
      >
        {calendarDays.map((date) => (
          <DayCell
            key={date}
            date={date}
            epoch={history.get(date) ?? null}
            isSelected={selectedDate === date}
            isToday={date === todayStr}
            onClick={() => handleDayClick(date)}
          />
        ))}
      </div>

      {/* Loading indicator */}
      {isLoading && (
        <div style={{ textAlign: 'center', opacity: 0.7 }}>Loading...</div>
      )}

      {/* Preview and travel controls */}
      {previewEpoch && selectedDate && selectedDate !== todayStr && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div
            style={{
              fontSize: '0.875em',
              opacity: 0.7,
              textAlign: 'center',
            }}
          >
            {formatDate(selectedDate)}
          </div>

          <EpochPreview epoch={previewEpoch} />

          <button
            onClick={handleTravelTo}
            style={{
              padding: '12px',
              background: 'var(--epoch-primary)',
              color: 'var(--epoch-void)',
              border: 'none',
              borderRadius: '8px',
              cursor: 'pointer',
              fontWeight: 'bold',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
            }}
          >
            <span style={{ fontSize: '1.2em' }}>⏪</span>
            Tune to This Epoch
          </button>

          <div
            style={{
              fontSize: '0.75em',
              opacity: 0.6,
              textAlign: 'center',
            }}
          >
            Viewing historical epochs is read-only. Sigils created will use the
            current epoch.
          </div>
        </div>
      )}

      {/* Legend */}
      <div
        style={{
          display: 'flex',
          gap: '16px',
          justifyContent: 'center',
          fontSize: '0.75em',
          opacity: 0.7,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <div
            style={{
              width: '12px',
              height: '12px',
              borderRadius: '4px',
              border: '2px solid var(--epoch-accent)',
            }}
          />
          <span>Today</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <div
            style={{
              width: '12px',
              height: '12px',
              borderRadius: '4px',
              background: 'var(--epoch-secondary)',
            }}
          />
          <span>Available</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <div
            style={{
              width: '12px',
              height: '12px',
              borderRadius: '4px',
              background: 'var(--epoch-void)',
              border: '1px solid var(--epoch-secondary)',
              opacity: 0.4,
            }}
          />
          <span>No Data</span>
        </div>
      </div>
    </div>
  );
}

export default EpochTimeline;
