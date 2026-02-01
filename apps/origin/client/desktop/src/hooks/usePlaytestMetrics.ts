/**
 * usePlaytestMetrics - React hook for connecting to the playtest metrics WebSocket
 *
 * Provides real-time metrics from the autonomous playtest loop running in the kernel.
 *
 * Usage:
 * ```tsx
 * const { metrics, state, connected, pause, resume, stop } = usePlaytestMetrics();
 * ```
 */

import { useCallback, useEffect, useRef, useState } from 'react';

// Types matching the kernel's LoopMetrics
export interface PlaytestMetrics {
  total_episodes: number;
  total_frames: number;
  total_transitions: number;
  successful_episodes: number;
  failed_episodes: number;
  success_rate: number;
  frames_per_hour: number;
  training_steps: number;
  current_loss: number;
  best_loss: number;
  coverage_ratio: number;
  exploration_diversity: number;
  plateau_count: number;
  policy_updates: number;
  uptime_seconds: number;
}

export type LoopState =
  | 'idle'
  | 'collecting'
  | 'packaging'
  | 'training'
  | 'evaluating'
  | 'deploying'
  | 'paused'
  | 'stopped'
  | 'disconnected';

export interface EpisodeInfo {
  id: string;
  path: string;
  duration_s?: number;
  frame_count?: number;
  world_id?: string;
}

export interface CoverageMap {
  episode_count: number;
  cumulative_voxels: number;
  mean_episode_score: number;
  coverage_growth_rate: number;
}

export interface UsePlaytestMetricsOptions {
  /** WebSocket URL (default: ws://127.0.0.1:8765) */
  url?: string;
  /** Auto-reconnect on disconnect (default: true) */
  autoReconnect?: boolean;
  /** Reconnect interval in ms (default: 2000) */
  reconnectInterval?: number;
  /** Subscribe to channels on connect (default: ['metrics', 'state', 'episodes']) */
  channels?: string[];
}

export interface UsePlaytestMetricsReturn {
  /** Current metrics (null if not connected) */
  metrics: PlaytestMetrics | null;
  /** Current loop state */
  state: LoopState;
  /** Whether connected to the server */
  connected: boolean;
  /** Connection error (if any) */
  error: string | null;
  /** Pause the loop */
  pause: () => void;
  /** Resume the loop */
  resume: () => void;
  /** Stop the loop */
  stop: () => void;
  /** Query episodes list */
  queryEpisodes: () => Promise<EpisodeInfo[]>;
  /** Query coverage map */
  queryCoverageMap: () => Promise<CoverageMap | null>;
  /** Manually reconnect */
  reconnect: () => void;
}

export function usePlaytestMetrics(
  options: UsePlaytestMetricsOptions = {}
): UsePlaytestMetricsReturn {
  const {
    url = 'ws://127.0.0.1:8765',
    autoReconnect = true,
    reconnectInterval = 2000,
    channels = ['metrics', 'state', 'episodes'],
  } = options;

  const [metrics, setMetrics] = useState<PlaytestMetrics | null>(null);
  const [state, setState] = useState<LoopState>('disconnected');
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingQueriesRef = useRef<Map<string, (data: unknown) => void>>(new Map());

  // Send message helper
  const send = useCallback((message: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    }
  }, []);

  // Connect to WebSocket
  const connect = useCallback(() => {
    // Clear any existing reconnect timeout
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    // Close existing connection
    if (wsRef.current) {
      wsRef.current.close();
    }

    try {
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnected(true);
        setError(null);
        setState('idle');

        // Subscribe to channels
        channels.forEach((channel) => {
          send({ type: 'subscribe', channel });
        });
      };

      ws.onclose = () => {
        setConnected(false);
        setState('disconnected');

        // Auto-reconnect
        if (autoReconnect) {
          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, reconnectInterval);
        }
      };

      ws.onerror = (event) => {
        setError('WebSocket connection error');
        console.error('Playtest metrics WebSocket error:', event);
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          handleMessage(data);
        } catch (e) {
          console.error('Failed to parse message:', e);
        }
      };
    } catch (e) {
      setError(`Failed to connect: ${e}`);
    }
  }, [url, autoReconnect, reconnectInterval, channels, send]);

  // Handle incoming messages
  const handleMessage = useCallback((data: Record<string, unknown>) => {
    switch (data.type) {
      case 'metrics':
        if (data.data) {
          setMetrics(data.data as PlaytestMetrics);
        }
        break;

      case 'state':
      case 'state_change':
        setState((data.state as LoopState) || 'idle');
        break;

      case 'response':
        // Handle query responses
        {
          const queryType = data.to as string;
          const resolver = pendingQueriesRef.current.get(queryType);
          if (resolver) {
            resolver(data.data);
            pendingQueriesRef.current.delete(queryType);
          }
        }
        break;

      case 'subscribed':
        // Acknowledgement, no action needed
        break;

      case 'command_ack':
        // Command acknowledged
        break;

      case 'error':
        setError(data.message as string);
        break;

      case 'pong':
        // Heartbeat response
        break;

      default:
        console.log('Unknown message type:', data.type);
    }
  }, []);

  // Control commands
  const pause = useCallback(() => {
    send({ type: 'command', action: 'pause' });
  }, [send]);

  const resume = useCallback(() => {
    send({ type: 'command', action: 'resume' });
  }, [send]);

  const stop = useCallback(() => {
    send({ type: 'command', action: 'stop' });
  }, [send]);

  // Query functions
  const queryEpisodes = useCallback((): Promise<EpisodeInfo[]> => {
    return new Promise((resolve) => {
      pendingQueriesRef.current.set('episodes', resolve as (data: unknown) => void);
      send({ type: 'query', what: 'episodes' });

      // Timeout after 5 seconds
      setTimeout(() => {
        if (pendingQueriesRef.current.has('episodes')) {
          pendingQueriesRef.current.delete('episodes');
          resolve([]);
        }
      }, 5000);
    });
  }, [send]);

  const queryCoverageMap = useCallback((): Promise<CoverageMap | null> => {
    return new Promise((resolve) => {
      pendingQueriesRef.current.set('coverage_map', resolve as (data: unknown) => void);
      send({ type: 'query', what: 'coverage_map' });

      // Timeout after 5 seconds
      setTimeout(() => {
        if (pendingQueriesRef.current.has('coverage_map')) {
          pendingQueriesRef.current.delete('coverage_map');
          resolve(null);
        }
      }, 5000);
    });
  }, [send]);

  const reconnect = useCallback(() => {
    connect();
  }, [connect]);

  // Initial connection
  useEffect(() => {
    connect();

    // Cleanup on unmount
    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connect]);

  // Heartbeat to keep connection alive
  useEffect(() => {
    if (!connected) return;

    const interval = setInterval(() => {
      send({ type: 'ping' });
    }, 30000);

    return () => clearInterval(interval);
  }, [connected, send]);

  return {
    metrics,
    state,
    connected,
    error,
    pause,
    resume,
    stop,
    queryEpisodes,
    queryCoverageMap,
    reconnect,
  };
}

export default usePlaytestMetrics;
