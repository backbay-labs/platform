'use client';

import { useRef, useEffect, useCallback } from 'react';
import type { StreamEvent } from '../types';

export interface AudioEngineProps {
  events: StreamEvent[];
  volume: number;
  enabled: boolean;
}

type EventType = StreamEvent['type'];

interface SoundConfig {
  frequency: number;
  duration: number;
  type: 'sine' | 'square' | 'sawtooth' | 'triangle';
  attack: number;
  decay: number;
  frequencyEnd?: number;
}

const SOUND_CONFIGS: Record<EventType, SoundConfig> = {
  command: {
    frequency: 800,
    duration: 50,
    type: 'sine',
    attack: 5,
    decay: 45,
  },
  output: {
    frequency: 220,
    duration: 80,
    type: 'triangle',
    attack: 10,
    decay: 70,
  },
  success: {
    frequency: 523,
    duration: 180,
    type: 'sine',
    attack: 20,
    decay: 160,
    frequencyEnd: 784,
  },
  error: {
    frequency: 150,
    duration: 200,
    type: 'sawtooth',
    attack: 10,
    decay: 190,
  },
  info: {
    frequency: 440,
    duration: 60,
    type: 'sine',
    attack: 5,
    decay: 55,
  },
};

const MIN_SOUND_INTERVAL_MS = 200;

export function AudioEngine({ events, volume, enabled }: AudioEngineProps) {
  const audioContextRef = useRef<AudioContext | null>(null);
  const lastProcessedIdRef = useRef<string | null>(null);
  const lastSoundTimeRef = useRef<number>(0);

  const getAudioContext = useCallback(() => {
    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContext();
    }
    if (audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }
    return audioContextRef.current;
  }, []);

  const playSound = useCallback(
    (eventType: EventType) => {
      if (!enabled || volume <= 0) return;

      const now = performance.now();
      if (now - lastSoundTimeRef.current < MIN_SOUND_INTERVAL_MS) {
        return;
      }
      lastSoundTimeRef.current = now;

      try {
        const ctx = getAudioContext();
        const config = SOUND_CONFIGS[eventType];

        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();

        oscillator.type = config.type;
        oscillator.frequency.setValueAtTime(config.frequency, ctx.currentTime);

        if (config.frequencyEnd) {
          oscillator.frequency.linearRampToValueAtTime(
            config.frequencyEnd,
            ctx.currentTime + config.duration / 1000
          );
        }

        const baseVolume = volume * 0.3;
        gainNode.gain.setValueAtTime(0, ctx.currentTime);
        gainNode.gain.linearRampToValueAtTime(
          baseVolume,
          ctx.currentTime + config.attack / 1000
        );
        gainNode.gain.linearRampToValueAtTime(
          0,
          ctx.currentTime + config.duration / 1000
        );

        oscillator.connect(gainNode);
        gainNode.connect(ctx.destination);

        oscillator.start(ctx.currentTime);
        oscillator.stop(ctx.currentTime + config.duration / 1000 + 0.01);

        oscillator.onended = () => {
          oscillator.disconnect();
          gainNode.disconnect();
        };
      } catch (e) {
        console.warn('AudioEngine: failed to play sound', e);
      }
    },
    [enabled, volume, getAudioContext]
  );

  useEffect(() => {
    if (!enabled || events.length === 0) return;

    const lastProcessedId = lastProcessedIdRef.current;
    let foundLastProcessed = lastProcessedId === null;
    let newEvents: StreamEvent[] = [];

    for (const event of events) {
      if (foundLastProcessed) {
        newEvents.push(event);
      } else if (event.id === lastProcessedId) {
        foundLastProcessed = true;
      }
    }

    if (!foundLastProcessed && events.length > 0) {
      newEvents = events.slice(-1);
    }

    if (newEvents.length > 0) {
      const latestEvent = newEvents[newEvents.length - 1];
      playSound(latestEvent.type);
      lastProcessedIdRef.current = latestEvent.id;
    }
  }, [events, enabled, playSound]);

  useEffect(() => {
    return () => {
      if (audioContextRef.current) {
        audioContextRef.current.close();
        audioContextRef.current = null;
      }
    };
  }, []);

  return null;
}
