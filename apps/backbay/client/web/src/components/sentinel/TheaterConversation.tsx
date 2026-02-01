'use client';

/**
 * TheaterConversation - 3D text conversation renderer for theater Canvas
 *
 * Renders conversation messages as 3D text using @react-three/drei Text component.
 * Features word-by-word reveal animation with 60ms stagger, matching the pattern
 * from SentinelConversation.tsx.
 *
 * Each message:
 * - Appears with staggered word reveal
 * - Has subtle emissive glow effect
 * - Older messages fade and drift upward as new ones arrive
 */

import { Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import React, { useMemo, useRef, useState, useEffect } from 'react';
import * as THREE from 'three';

import type { TheaterMessage } from '@/state/sentinelStore';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface TheaterConversationProps {
  messages: TheaterMessage[];
  pendingMessage: string | null;
  maxVisibleMessages?: number;
}

interface WordState {
  word: string;
  visible: boolean;
  opacity: number;
}

interface MessageState {
  id: string;
  role: 'user' | 'assistant';
  words: WordState[];
  animationComplete: boolean;
  baseY: number;
  currentY: number;
  opacity: number;
  targetOpacity: number;
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const WORD_REVEAL_DELAY_MS = 60;
const GOLD_COLOR = '#d4a84b';
const USER_COLOR = '#9da5b4';
const MESSAGE_SPACING = 0.6;
const BASE_Y_POSITION = -2.5;
const DRIFT_SPEED = 0.15;
const FADE_SPEED = 2;
const FONT_SIZE_ASSISTANT = 0.22;
const FONT_SIZE_USER = 0.18;
const FONT_URL = '/fonts/CormorantGaramond-Regular.woff';
const MAX_LINE_WIDTH = 6;

// -----------------------------------------------------------------------------
// MessageGroup Component
// -----------------------------------------------------------------------------

interface MessageGroupProps {
  state: MessageState;
  index: number;
  totalVisible: number;
}

const MessageGroup: React.FC<MessageGroupProps> = ({ state, index, totalVisible }) => {
  const groupRef = useRef<THREE.Group>(null);
  const textRef = useRef<THREE.Mesh>(null);

  const isAssistant = state.role === 'assistant';
  const color = isAssistant ? GOLD_COLOR : USER_COLOR;
  const fontSize = isAssistant ? FONT_SIZE_ASSISTANT : FONT_SIZE_USER;

  // Build displayed text from visible words
  const displayText = useMemo(() => {
    return state.words
      .filter((w) => w.visible)
      .map((w) => w.word)
      .join(' ');
  }, [state.words]);

  // Calculate word-level opacity for glow effect
  const avgWordOpacity = useMemo(() => {
    const visibleWords = state.words.filter((w) => w.visible);
    if (visibleWords.length === 0) return 0;
    return visibleWords.reduce((sum, w) => sum + w.opacity, 0) / visibleWords.length;
  }, [state.words]);

  // Animation frame for smooth transitions
  useFrame((_, delta) => {
    if (!groupRef.current) return;

    // Smooth Y position transition
    const targetY = state.currentY;
    groupRef.current.position.y += (targetY - groupRef.current.position.y) * delta * 4;

    // Apply opacity
    if (textRef.current) {
      const material = textRef.current.material as THREE.MeshBasicMaterial;
      if (material) {
        material.opacity = state.opacity * avgWordOpacity;
      }
    }
  });

  if (!displayText) return null;

  // Emissive intensity based on recency (newer = brighter)
  const emissiveIntensity = Math.max(0.3, 1 - index * 0.2);

  return (
    <group ref={groupRef} position={[0, state.baseY, 0]}>
      <Text
        ref={textRef}
        fontSize={fontSize}
        color={color}
        anchorX="center"
        anchorY="top"
        textAlign="center"
        maxWidth={MAX_LINE_WIDTH}
        lineHeight={1.4}
        letterSpacing={0.02}
        font={FONT_URL}
        outlineWidth={0.008}
        outlineColor="rgba(0,0,0,0.5)"
        outlineOpacity={state.opacity * avgWordOpacity * 0.6}
        fillOpacity={state.opacity * avgWordOpacity}
      >
        {displayText}
        <meshBasicMaterial
          transparent
          opacity={state.opacity * avgWordOpacity}
          color={color}
          toneMapped={false}
        />
      </Text>

      {/* Subtle glow halo behind text */}
      {isAssistant && state.opacity > 0.3 && (
        <Text
          fontSize={fontSize * 1.02}
          color={GOLD_COLOR}
          anchorX="center"
          anchorY="top"
          textAlign="center"
          maxWidth={MAX_LINE_WIDTH}
          lineHeight={1.4}
          letterSpacing={0.02}
          font={FONT_URL}
          position={[0, 0, -0.05]}
          fillOpacity={state.opacity * avgWordOpacity * emissiveIntensity * 0.3}
        >
          {displayText}
          <meshBasicMaterial
            transparent
            opacity={state.opacity * avgWordOpacity * emissiveIntensity * 0.3}
            color={GOLD_COLOR}
            toneMapped={false}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </Text>
      )}
    </group>
  );
};

// -----------------------------------------------------------------------------
// Main Component
// -----------------------------------------------------------------------------

export const TheaterConversation: React.FC<TheaterConversationProps> = ({
  messages,
  pendingMessage,
  maxVisibleMessages = 3,
}) => {
  const [messageStates, setMessageStates] = useState<MessageState[]>([]);
  const animationTimersRef = useRef<Map<string, NodeJS.Timeout[]>>(new Map());

  // Get visible messages (most recent N)
  const visibleMessages = useMemo(() => {
    return messages.slice(-maxVisibleMessages);
  }, [messages, maxVisibleMessages]);

  // Initialize or update message states when messages change
  useEffect(() => {
    setMessageStates((prevStates) => {
      const newStates: MessageState[] = [];
      const existingIds = new Set(prevStates.map((s) => s.id));

      visibleMessages.forEach((msg, index) => {
        const existingState = prevStates.find((s) => s.id === msg.id);

        if (existingState) {
          // Update existing message position
          newStates.push({
            ...existingState,
            baseY: BASE_Y_POSITION - index * MESSAGE_SPACING,
          });
        } else {
          // Create new message state with word animation
          const words = msg.content.split(' ').filter(Boolean).map((word) => ({
            word,
            visible: false,
            opacity: 0,
          }));

          newStates.push({
            id: msg.id,
            role: msg.role,
            words,
            animationComplete: false,
            baseY: BASE_Y_POSITION - index * MESSAGE_SPACING,
            currentY: BASE_Y_POSITION - index * MESSAGE_SPACING,
            opacity: 1,
            targetOpacity: 1,
          });
        }
      });

      // Mark messages that are no longer visible to fade out
      prevStates.forEach((state) => {
        if (!visibleMessages.find((m) => m.id === state.id)) {
          // Clear any pending animation timers
          const timers = animationTimersRef.current.get(state.id);
          if (timers) {
            timers.forEach(clearTimeout);
            animationTimersRef.current.delete(state.id);
          }
        }
      });

      return newStates;
    });
  }, [visibleMessages]);

  // Start word reveal animation for new messages
  useEffect(() => {
    messageStates.forEach((state) => {
      // Skip if animation already started or complete
      if (state.animationComplete || animationTimersRef.current.has(state.id)) {
        return;
      }

      const timers: NodeJS.Timeout[] = [];
      animationTimersRef.current.set(state.id, timers);

      state.words.forEach((_, wordIndex) => {
        const timer = setTimeout(() => {
          setMessageStates((prev) =>
            prev.map((s) => {
              if (s.id !== state.id) return s;

              const newWords = [...s.words];
              if (newWords[wordIndex]) {
                newWords[wordIndex] = {
                  ...newWords[wordIndex],
                  visible: true,
                  opacity: 1,
                };
              }

              const allVisible = newWords.every((w) => w.visible);

              return {
                ...s,
                words: newWords,
                animationComplete: allVisible,
              };
            })
          );
        }, wordIndex * WORD_REVEAL_DELAY_MS);

        timers.push(timer);
      });
    });

    return () => {
      // Cleanup timers on unmount
      animationTimersRef.current.forEach((timers) => {
        timers.forEach(clearTimeout);
      });
    };
  }, [messageStates.map((s) => s.id).join(',')]);

  // Update message positions for drift effect
  useFrame((_, delta) => {
    setMessageStates((prev) => {
      let hasChanges = false;
      const newStates = prev.map((state, index) => {
        const isOldest = index === 0 && prev.length >= maxVisibleMessages;
        const targetOpacity = isOldest ? 0 : 1;
        const targetY = isOldest
          ? state.baseY + DRIFT_SPEED
          : state.baseY;

        const newOpacity = THREE.MathUtils.lerp(
          state.opacity,
          targetOpacity,
          delta * FADE_SPEED
        );
        const newY = THREE.MathUtils.lerp(
          state.currentY,
          targetY,
          delta * DRIFT_SPEED * 10
        );

        if (
          Math.abs(newOpacity - state.opacity) > 0.001 ||
          Math.abs(newY - state.currentY) > 0.001
        ) {
          hasChanges = true;
          return {
            ...state,
            opacity: newOpacity,
            currentY: newY,
            targetOpacity,
          };
        }

        return state;
      });

      return hasChanges ? newStates : prev;
    });
  });

  // Filter out fully faded messages
  const activeStates = useMemo(() => {
    return messageStates.filter((s) => s.opacity > 0.01);
  }, [messageStates]);

  return (
    <group>
      {activeStates.map((state, index) => (
        <MessageGroup
          key={state.id}
          state={state}
          index={index}
          totalVisible={activeStates.length}
        />
      ))}

      {/* Pending message indicator */}
      {pendingMessage && (
        <group position={[0, BASE_Y_POSITION - activeStates.length * MESSAGE_SPACING, 0]}>
          <Text
            fontSize={FONT_SIZE_USER}
            color={USER_COLOR}
            anchorX="center"
            anchorY="top"
            textAlign="center"
            maxWidth={MAX_LINE_WIDTH}
            font={FONT_URL}
            fillOpacity={0.5}
          >
            {pendingMessage}
            <meshBasicMaterial
              transparent
              opacity={0.5}
              color={USER_COLOR}
              toneMapped={false}
            />
          </Text>
        </group>
      )}
    </group>
  );
};

export default TheaterConversation;
