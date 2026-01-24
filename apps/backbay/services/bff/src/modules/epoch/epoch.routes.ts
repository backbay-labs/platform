/**
 * Epoch API Routes
 * Exposes epoch state, signals, and history endpoints
 */

import { Elysia, t } from 'elysia';
import { success, failure } from '../../core/types';
import { getGlobalEvolver } from './evolution';
import {
  initializeEpochStore,
  saveEpochSnapshot,
  getEpochHistory,
  getEpochForDate,
} from './epoch.store';
import { computeCurrentSignals } from './signals';
import type { EpochState } from './types';

// WebSocket subscribers for real-time updates
const epochSubscribers = new Set<{
  send: (data: string) => void;
  close: () => void;
}>();

/**
 * Broadcast epoch update to all subscribers
 */
export function broadcastEpochUpdate(epoch: EpochState): void {
  const message = JSON.stringify({
    type: 'epoch_update',
    epoch,
    timestamp: Date.now(),
  });

  for (const subscriber of epochSubscribers) {
    try {
      subscriber.send(message);
    } catch (error) {
      // Remove failed subscribers
      epochSubscribers.delete(subscriber);
    }
  }
}

// Evolution tick interval handle
let evolutionInterval: ReturnType<typeof setInterval> | null = null;

/**
 * Start the epoch evolution ticker
 */
export function startEvolutionTicker(intervalMs: number = 5 * 60 * 1000): void {
  if (evolutionInterval) {
    clearInterval(evolutionInterval);
  }

  evolutionInterval = setInterval(async () => {
    try {
      const evolver = getGlobalEvolver();
      const newEpoch = evolver.tick();

      // Save snapshot periodically
      await saveEpochSnapshot(newEpoch);

      // Broadcast to subscribers
      broadcastEpochUpdate(newEpoch);

      console.log(`[Epoch] Evolved to day ${newEpoch.epoch_day}, energy: ${newEpoch.mood.energy.toFixed(2)}`);
    } catch (error) {
      console.error('[Epoch] Evolution tick failed:', error);
    }
  }, intervalMs);

  console.log(`[Epoch] Evolution ticker started (interval: ${intervalMs}ms)`);
}

/**
 * Stop the epoch evolution ticker
 */
export function stopEvolutionTicker(): void {
  if (evolutionInterval) {
    clearInterval(evolutionInterval);
    evolutionInterval = null;
    console.log('[Epoch] Evolution ticker stopped');
  }
}

// Epoch state response schema
const epochStateSchema = t.Object({
  epoch_id: t.String(),
  epoch_name: t.String(),
  epoch_day: t.Number(),
  epoch_total_days: t.Number(),
  palette: t.Object({
    primary: t.String(),
    secondary: t.String(),
    accent: t.String(),
    void: t.String(),
    glow: t.String(),
  }),
  geometry_bias: t.Object({
    curves_vs_angles: t.Number(),
    density: t.Number(),
    symmetry_preference: t.Number(),
    style_weights: t.Object({
      gothic: t.Number(),
      circuit: t.Number(),
      runic: t.Number(),
      organic: t.Number(),
    }),
  }),
  mood: t.Object({
    light_dark: t.Number(),
    energy: t.Number(),
    tempo_bpm: t.Number(),
  }),
  signals: t.Object({
    lunar_phase: t.Number(),
    time_of_day: t.String(),
    collective_creations_24h: t.Number(),
    dominant_traits_24h: t.Array(t.String()),
    reality_sentiment: t.Number(),
  }),
  updated_at: t.Number(),
  next_major_shift: t.Number(),
});

export const epochRoutes = new Elysia({ name: 'epoch-routes', prefix: '/epoch' })
  // Initialize on startup
  .onStart(async () => {
    await initializeEpochStore();
    // Start evolution ticker (5 minutes by default)
    startEvolutionTicker();
  })
  .onStop(() => {
    stopEvolutionTicker();
  })

  // GET /api/v1/epoch - Get current epoch state
  .get(
    '/',
    () => {
      const epoch = getGlobalEvolver().getEpoch();
      return success(epoch);
    },
    {
      detail: {
        tags: ['epoch'],
        summary: 'Get current epoch state',
        description: 'Returns the current global epoch state including palette, mood, and signals',
      },
      response: {
        200: t.Object({
          success: t.Literal(true),
          data: epochStateSchema,
        }),
      },
    }
  )

  // GET /api/v1/epoch/signals - Get current reality signals
  .get(
    '/signals',
    () => {
      const signals = computeCurrentSignals();
      return success(signals);
    },
    {
      detail: {
        tags: ['epoch'],
        summary: 'Get current reality signals',
        description: 'Returns lunar phase, time of day, and collective metrics',
      },
    }
  )

  // GET /api/v1/epoch/history - Get epoch history
  .get(
    '/history',
    async ({ query }) => {
      const days = query.days ?? 30;
      const history = await getEpochHistory(days);
      return success({ history, count: history.length });
    },
    {
      query: t.Object({
        days: t.Optional(t.Number({ minimum: 1, maximum: 365 })),
      }),
      detail: {
        tags: ['epoch'],
        summary: 'Get epoch history',
        description: 'Returns daily epoch snapshots for time travel feature',
      },
    }
  )

  // GET /api/v1/epoch/at/:date - Get epoch for specific date
  .get(
    '/at/:date',
    async ({ params }) => {
      const date = new Date(params.date);
      if (isNaN(date.getTime())) {
        return failure('Invalid date format', 400);
      }

      const epoch = await getEpochForDate(date);
      if (!epoch) {
        return failure('No epoch data available for this date', 404);
      }

      return success(epoch);
    },
    {
      params: t.Object({
        date: t.String({ format: 'date' }),
      }),
      detail: {
        tags: ['epoch'],
        summary: 'Get epoch for specific date',
        description: 'Returns the epoch state for a specific date (for time travel)',
      },
    }
  )

  // POST /api/v1/epoch/tick - Force evolution tick (admin)
  .post(
    '/tick',
    async () => {
      const evolver = getGlobalEvolver();
      const newEpoch = evolver.tick();

      await saveEpochSnapshot(newEpoch);
      broadcastEpochUpdate(newEpoch);

      return success({
        epoch: newEpoch,
        message: 'Evolution tick executed',
      });
    },
    {
      detail: {
        tags: ['epoch', 'admin'],
        summary: 'Force evolution tick',
        description: 'Manually trigger an epoch evolution cycle',
      },
    }
  )

  // WebSocket for real-time epoch updates
  .ws('/live', {
    open(ws) {
      const subscriber = {
        send: (data: string) => ws.send(data),
        close: () => ws.close(),
      };
      epochSubscribers.add(subscriber);

      // Send current epoch immediately
      const epoch = getGlobalEvolver().getEpoch();
      ws.send(JSON.stringify({
        type: 'epoch_init',
        epoch,
        timestamp: Date.now(),
      }));

      console.log(`[Epoch] WebSocket client connected (total: ${epochSubscribers.size})`);
    },
    message(ws, message) {
      // Handle ping/pong for keepalive
      if (message === 'ping') {
        ws.send('pong');
      }
    },
    close(ws) {
      // Find and remove subscriber
      for (const subscriber of epochSubscribers) {
        if (subscriber.send === ws.send) {
          epochSubscribers.delete(subscriber);
          break;
        }
      }
      console.log(`[Epoch] WebSocket client disconnected (total: ${epochSubscribers.size})`);
    },
  });
