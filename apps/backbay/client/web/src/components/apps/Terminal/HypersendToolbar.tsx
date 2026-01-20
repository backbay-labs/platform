'use client';

import { useState, useRef, useEffect } from 'react';
import styled, { keyframes } from 'styled-components';
import { useTerminalStore } from '@/state/terminalStore';

const shimmer = keyframes`
  0% {
    background-position: -100% 0;
  }
  100% {
    background-position: 200% 0;
  }
`;

const Container = styled.div`
  position: relative;
`;

const HypersendButton = styled.button<{ $disabled?: boolean }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  background: ${({ $disabled, theme }) => $disabled
    ? theme.colors.bgRaised
    : `linear-gradient(
        135deg,
        ${theme.colors.gold} 0%,
        ${theme.colors.goldDim} 50%,
        ${theme.colors.gold} 100%
      )`
  };
  background-size: 200% 100%;
  border: none;
  border-radius: 4px;
  color: ${({ $disabled, theme }) => $disabled ? theme.colors.textMuted : theme.colors.bgVoid};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 11px;
  font-weight: 600;
  cursor: ${({ $disabled }) => $disabled ? 'not-allowed' : 'pointer'};
  transition: all 0.2s ease;
  opacity: ${({ $disabled }) => $disabled ? 0.6 : 1};

  &:hover:not([disabled]) {
    animation: ${({ $disabled }) => $disabled ? 'none' : shimmer} 1.5s ease infinite;
    box-shadow: ${({ $disabled, theme }) => $disabled ? 'none' : `0 2px 12px ${theme.colors.goldGlow}`};
  }

  svg {
    width: 14px;
    height: 14px;
  }
`;

const Dropdown = styled.div<{ $open: boolean }>`
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  min-width: 180px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 6px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
  z-index: 100;
  opacity: ${({ $open }) => ($open ? 1 : 0)};
  visibility: ${({ $open }) => ($open ? 'visible' : 'hidden')};
  transform: translateY(${({ $open }) => ($open ? 0 : -8)}px);
  transition: all 0.15s ease;
`;

const DropdownHeader = styled.div`
  padding: 8px 12px;
  font-size: 10px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.textMuted};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const DropdownItem = styled.button`
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 12px;
  background: transparent;
  border: none;
  text-align: left;
  cursor: pointer;
  transition: background 0.1s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }

  &:not(:last-child) {
    border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  }
`;

const ItemIcon = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: 6px;
  font-size: 16px;
`;

const ItemContent = styled.div`
  flex: 1;
`;

const ItemTitle = styled.div`
  font-size: 13px;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.textBase};
`;

const ItemShortcut = styled.div`
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  font-family: ${({ theme }) => theme.fonts.mono};
`;

const Toast = styled.div<{ $visible: boolean }>`
  position: fixed;
  bottom: 24px;
  right: 24px;
  padding: 12px 20px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.gold};
  border-radius: 8px;
  color: ${({ theme }) => theme.colors.textBase};
  font-size: 13px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
  z-index: 1000;
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  transform: translateY(${({ $visible }) => ($visible ? 0 : 20)}px);
  transition: all 0.2s ease;
  pointer-events: ${({ $visible }) => ($visible ? 'auto' : 'none')};
`;

const ToastIcon = styled.span`
  margin-right: 8px;
`;

interface HypersendToolbarProps {
  sessionId?: string;
}

export function HypersendToolbar({ sessionId }: HypersendToolbarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { hypersend } = useTerminalStore();

  const isDisabled = !sessionId;

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleHypersend = (destination: 'claude' | 'chatgpt') => {
    if (!sessionId) return;
    hypersend(sessionId, { destination });
    setIsOpen(false);
    setShowToast(true);

    // Hide toast after 3 seconds
    setTimeout(() => setShowToast(false), 3000);
  };

  const handleClick = () => {
    if (!isDisabled) {
      setIsOpen(!isOpen);
    }
  };

  return (
    <Container ref={containerRef}>
      <HypersendButton $disabled={isDisabled} onClick={handleClick}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </svg>
        Hypersend
      </HypersendButton>

      <Dropdown $open={isOpen}>
        <DropdownHeader>Send context to</DropdownHeader>

        <DropdownItem onClick={() => handleHypersend('claude')}>
          <ItemIcon>C</ItemIcon>
          <ItemContent>
            <ItemTitle>Claude</ItemTitle>
            <ItemShortcut>Cmd+Shift+S</ItemShortcut>
          </ItemContent>
        </DropdownItem>

        <DropdownItem onClick={() => handleHypersend('chatgpt')}>
          <ItemIcon>G</ItemIcon>
          <ItemContent>
            <ItemTitle>ChatGPT</ItemTitle>
            <ItemShortcut>-</ItemShortcut>
          </ItemContent>
        </DropdownItem>
      </Dropdown>

      <Toast $visible={showToast}>
        <ToastIcon>&#x2728;</ToastIcon>
        Context copied - paste into your AI assistant
      </Toast>
    </Container>
  );
}
