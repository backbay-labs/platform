'use client';

import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import styled, { keyframes, css } from 'styled-components';
import {
  stubAssets,
  stubWatchlist,
  stubNews,
  stubPortfolio,
  stubHistoricalData,
  type Asset,
  type TimeRange,
} from './stubData';

interface PortfolioProps {
  id: string;
}

// ============================================================================
// Animations
// ============================================================================

const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
`;

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.6; }
`;

const drawLine = keyframes`
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
`;

const fadeInGradient = keyframes`
  from { opacity: 0; }
  to { opacity: 0.25; }
`;

// ============================================================================
// Layout
// ============================================================================

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgVoid};
  overflow: hidden;
`;

const ScrollArea = styled.div`
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;

  &::-webkit-scrollbar {
    width: 6px;
  }
  &::-webkit-scrollbar-track {
    background: transparent;
  }
  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
    border-radius: 3px;
  }
`;

// ============================================================================
// Hero Section - Portfolio Value & Chart
// ============================================================================

const HeroSection = styled.div`
  padding: 32px 24px 16px;
  animation: ${fadeIn} 0.4s ease-out;
  overflow: hidden;
`;

const PortfolioValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 42px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: ${({ theme }) => theme.colors.textBright};
  line-height: 1;
`;

const PortfolioChange = styled.div<{ $positive: boolean }>`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 14px;
  color: ${({ $positive, theme }) =>
    $positive ? theme.colors.gold : '#e74c3c'};
`;

const ChangeArrow = styled.span<{ $positive: boolean }>`
  display: inline-block;
  transform: ${({ $positive }) => $positive ? 'rotate(-45deg)' : 'rotate(45deg)'};
`;

const ChartContainer = styled.div`
  height: 220px;
  margin: 24px 0 16px;
  position: relative;
  width: 100%;
`;

const ChartSvg = styled.svg`
  width: 100%;
  height: 100%;
  overflow: visible;
`;

const ChartPath = styled.path<{ $positive: boolean; $animate?: boolean; $glow?: boolean }>`
  fill: none;
  stroke: ${({ $positive, theme }) =>
    $positive ? theme.colors.gold : '#e74c3c'};
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;

  ${({ $animate }) => $animate && css`
    stroke-dasharray: 1;
    stroke-dashoffset: 1;
    animation: ${drawLine} 1s ease-out forwards;
  `}

  ${({ $glow, $positive, theme }) => $glow && css`
    filter: drop-shadow(0 0 6px ${$positive ? theme.colors.gold : '#e74c3c'});
  `}
`;

const ChartGradient = styled.path<{ $positive: boolean; $animate?: boolean }>`
  fill: url(#chartGradient);
  opacity: 0.25;

  ${({ $animate }) => $animate && css`
    opacity: 0;
    animation: ${fadeInGradient} 0.8s ease-out 0.3s forwards;
  `}
`;

const ChartDot = styled.circle<{ $positive: boolean }>`
  fill: ${({ $positive, theme }) =>
    $positive ? theme.colors.gold : '#e74c3c'};
  filter: drop-shadow(0 0 8px ${({ $positive, theme }) =>
    $positive ? theme.colors.gold : '#e74c3c'});
  transition: all 0.3s ease;
`;

const ChartHoverLine = styled.line`
  stroke: ${({ theme }) => theme.colors.textMuted};
  stroke-width: 1;
  stroke-dasharray: 4, 4;
  opacity: 0.5;
`;

const ChartTooltip = styled.div<{ $x: number; $y: number; $visible: boolean }>`
  position: absolute;
  left: ${({ $x }) => $x}px;
  top: ${({ $y }) => $y}px;
  transform: translate(-50%, calc(-100% - 16px));
  padding: 8px 12px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 6px;
  pointer-events: none;
  opacity: ${({ $visible }) => $visible ? 1 : 0};
  transition: opacity 0.15s ease, left 0.05s ease, top 0.05s ease;
  z-index: 10;
  white-space: nowrap;
`;

const TooltipValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 16px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
`;

const TooltipTime = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-top: 2px;
`;

const TimeRangeRow = styled.div`
  display: flex;
  gap: 4px;
  padding: 0 24px;
`;

const TimeButton = styled.button<{ $active: boolean }>`
  flex: 1;
  padding: 10px 0;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  background: ${({ $active, theme }) =>
    $active ? theme.colors.bgRaised : 'transparent'};
  border: none;
  border-radius: 4px;
  color: ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    color: ${({ theme }) => theme.colors.textBright};
    background: ${({ theme }) => theme.colors.bgSurface};
  }
`;

// ============================================================================
// Stats Row
// ============================================================================

const StatsRow = styled.div`
  display: flex;
  gap: 16px;
  padding: 20px 24px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  margin-top: 16px;
`;

const StatCard = styled.div`
  flex: 1;
  padding: 16px;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 8px;
`;

const StatLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 6px;
`;

const StatValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 18px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
`;

// ============================================================================
// Section Headers
// ============================================================================

const SectionHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 24px 12px;
`;

const SectionTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 16px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0;
`;

const SectionAction = styled.button`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.gold};
  background: none;
  border: none;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
`;

// ============================================================================
// Asset List
// ============================================================================

const AssetList = styled.div`
  display: flex;
  flex-direction: column;
`;

const AssetItem = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 24px;
  cursor: pointer;
  transition: background 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgBase};
  }
`;

const AssetIcon = styled.div<{ $type: string }>`
  width: 40px;
  height: 40px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  font-weight: 600;
  flex-shrink: 0;

  ${({ $type, theme }) => {
    switch ($type) {
      case 'asset':
        return `background: ${theme.colors.goldGlow}; color: ${theme.colors.gold};`;
      case 'token':
        return `background: ${theme.colors.steelGlow}; color: ${theme.colors.steelBright};`;
      case 'index':
        return `background: rgba(139, 105, 20, 0.15); color: #b8860b;`;
      case 'node':
        return `background: ${theme.colors.bgRaised}; color: ${theme.colors.textDim};`;
      default:
        return `background: ${theme.colors.bgRaised}; color: ${theme.colors.textDim};`;
    }
  }}
`;

const AssetInfo = styled.div`
  flex: 1;
  min-width: 0;
`;

const AssetSymbol = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 14px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
  display: flex;
  align-items: center;
  gap: 6px;
`;

const VerifiedBadge = styled.span`
  color: ${({ theme }) => theme.colors.gold};
  font-size: 10px;
`;

const AssetName = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textMuted};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const SparklineContainer = styled.div`
  width: 60px;
  height: 32px;
  flex-shrink: 0;
`;

const SparklineSvg = styled.svg`
  width: 100%;
  height: 100%;
`;

const SparklinePath = styled.path<{ $positive: boolean }>`
  fill: none;
  stroke: ${({ $positive, theme }) =>
    $positive ? theme.colors.gold : '#e74c3c'};
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
`;

const AssetPrices = styled.div`
  text-align: right;
  min-width: 80px;
`;

const AssetPrice = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 14px;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.textBright};
`;

const AssetChange = styled.div<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ $positive, theme }) =>
    $positive ? theme.colors.gold : '#e74c3c'};
`;

// ============================================================================
// Watchlist
// ============================================================================

const WatchlistGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
  padding: 0 24px;
`;

const WatchlistCard = styled.div`
  padding: 14px;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const WatchlistSymbol = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 13px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
`;

const WatchlistPrice = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textBase};
  margin-top: 4px;
`;

const WatchlistChange = styled.div<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ $positive, theme }) =>
    $positive ? theme.colors.gold : '#e74c3c'};
  margin-top: 2px;
`;

// ============================================================================
// News
// ============================================================================

const NewsList = styled.div`
  display: flex;
  flex-direction: column;
`;

const NewsItem = styled.div`
  padding: 14px 24px;
  cursor: pointer;
  transition: background 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgBase};
  }
`;

const NewsTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: ${({ theme }) => theme.colors.textBright};
  line-height: 1.4;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;

const NewsMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const NewsSymbol = styled.span`
  padding: 2px 6px;
  background: ${({ theme }) => theme.colors.goldGlow};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.gold};
`;

// ============================================================================
// Trade Modal
// ============================================================================

const modalFadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

const modalSlideUp = keyframes`
  from { opacity: 0; transform: translateY(20px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
`;

// Success animations
const checkmarkDraw = keyframes`
  0% { stroke-dashoffset: 50; }
  100% { stroke-dashoffset: 0; }
`;

const circleDraw = keyframes`
  0% { stroke-dashoffset: 166; }
  100% { stroke-dashoffset: 0; }
`;

const successScale = keyframes`
  0% { transform: scale(0.8); opacity: 0; }
  50% { transform: scale(1.05); }
  100% { transform: scale(1); opacity: 1; }
`;

const successGlow = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(212, 168, 75, 0.4); }
  50% { box-shadow: 0 0 0 20px rgba(212, 168, 75, 0); }
  100% { box-shadow: 0 0 0 0 rgba(212, 168, 75, 0); }
`;

const confettiFloat = keyframes`
  0% { transform: translateY(0) rotate(0deg); opacity: 1; }
  100% { transform: translateY(-100px) rotate(720deg); opacity: 0; }
`;

const numberCount = keyframes`
  0% { transform: translateY(20px); opacity: 0; }
  20% { transform: translateY(0); opacity: 1; }
  80% { transform: translateY(0); opacity: 1; }
  100% { transform: translateY(-10px); opacity: 0; }
`;

// Processing spinner animations
const spinnerRotate = keyframes`
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
`;

const spinnerDash = keyframes`
  0% { stroke-dasharray: 1, 150; stroke-dashoffset: 0; }
  50% { stroke-dasharray: 90, 150; stroke-dashoffset: -35; }
  100% { stroke-dasharray: 90, 150; stroke-dashoffset: -124; }
`;

const processingPulse = keyframes`
  0%, 100% { opacity: 0.5; }
  50% { opacity: 1; }
`;

const ModalOverlay = styled.div`
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.85);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
  animation: ${modalFadeIn} 0.2s ease-out;
`;

const ModalContent = styled.div`
  width: 90%;
  max-width: 400px;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 12px;
  overflow: hidden;
  animation: ${modalSlideUp} 0.25s ease-out;
`;

const ModalHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const ModalAssetInfo = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const ModalAssetIcon = styled.div<{ $type: string }>`
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 14px;
  font-weight: 600;

  ${({ $type, theme }) => {
    switch ($type) {
      case 'asset':
        return `background: ${theme.colors.goldGlow}; color: ${theme.colors.gold};`;
      case 'token':
        return `background: ${theme.colors.steelGlow}; color: ${theme.colors.steelBright};`;
      case 'index':
        return `background: rgba(139, 105, 20, 0.15); color: #b8860b;`;
      case 'node':
        return `background: ${theme.colors.bgRaised}; color: ${theme.colors.textDim};`;
      default:
        return `background: ${theme.colors.bgRaised}; color: ${theme.colors.textDim};`;
    }
  }}
`;

const ModalAssetDetails = styled.div``;

const ModalAssetSymbol = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 18px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
  display: flex;
  align-items: center;
  gap: 6px;
`;

const ModalAssetName = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-top: 2px;
`;

const ModalCloseButton = styled.button`
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: none;
  border-radius: 50%;
  color: ${({ theme }) => theme.colors.textDim};
  font-size: 18px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgSurface};
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

const TradeTabs = styled.div`
  display: flex;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const TradeTab = styled.button<{ $active: boolean; $type: 'buy' | 'sell' }>`
  flex: 1;
  padding: 14px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  cursor: pointer;
  transition: all 0.15s ease;

  ${({ $active, $type, theme }) => {
    const color = $type === 'buy' ? theme.colors.gold : '#e74c3c';
    return $active
      ? `color: ${color}; border-bottom-color: ${color};`
      : `color: ${theme.colors.textDim}; &:hover { color: ${theme.colors.textBase}; }`;
  }}
`;

const TradeBody = styled.div`
  padding: 24px 20px;
`;

const TradeInputGroup = styled.div`
  margin-bottom: 20px;
`;

const TradeInputLabel = styled.label`
  display: block;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 8px;
`;

const TradeInputWrapper = styled.div`
  display: flex;
  align-items: center;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 8px;
  overflow: hidden;
  transition: border-color 0.15s ease;

  &:focus-within {
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const TradeInput = styled.input`
  flex: 1;
  padding: 14px 16px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 24px;
  font-weight: 600;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textBright};
  outline: none;

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }

  /* Hide number spinners */
  &::-webkit-outer-spin-button,
  &::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
  }
  -moz-appearance: textfield;
`;

const TradeInputSuffix = styled.span`
  padding: 14px 16px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textMuted};
  border-left: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgBase};
`;

const QuickAmounts = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 12px;
`;

const QuickAmountButton = styled.button`
  flex: 1;
  padding: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 6px;
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const TradePreview = styled.div`
  padding: 16px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: 8px;
  margin-bottom: 20px;
`;

const TradePreviewRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;

  & + & {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  }
`;

const TradePreviewLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const TradePreviewValue = styled.span<{ $highlight?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 13px;
  font-weight: 500;
  color: ${({ $highlight, theme }) =>
    $highlight ? theme.colors.gold : theme.colors.textBright};
`;

const TradeButton = styled.button<{ $type: 'buy' | 'sell' }>`
  width: 100%;
  padding: 16px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.15s ease;

  ${({ $type, theme }) => {
    const color = $type === 'buy' ? theme.colors.gold : '#e74c3c';
    return css`
      background: ${color};
      color: ${theme.colors.bgVoid};

      &:hover {
        filter: brightness(1.1);
        transform: translateY(-1px);
      }

      &:disabled {
        opacity: 0.5;
        cursor: not-allowed;
        transform: none;
        filter: none;
      }
    `;
  }}
`;

const TradeFooter = styled.div`
  padding: 16px 20px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const TradeFooterLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const TradeFooterValue = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 14px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
`;

// ============================================================================
// Success Overlay
// ============================================================================

const SuccessOverlay = styled.div`
  position: absolute;
  inset: 0;
  background: ${({ theme }) => theme.colors.bgBase};
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px;
  animation: ${modalFadeIn} 0.2s ease-out;
`;

const SuccessIconWrapper = styled.div`
  width: 80px;
  height: 80px;
  position: relative;
  animation: ${successScale} 0.5s ease-out;
`;

const SuccessCircle = styled.svg`
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
`;

const SuccessCirclePath = styled.circle<{ $type: 'buy' | 'sell' }>`
  fill: none;
  stroke: ${({ $type, theme }) => $type === 'buy' ? theme.colors.gold : '#e74c3c'};
  stroke-width: 3;
  stroke-linecap: round;
  stroke-dasharray: 166;
  stroke-dashoffset: 166;
  animation: ${circleDraw} 0.6s ease-out forwards;
`;

const SuccessCheckmark = styled.svg`
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 36px;
  height: 36px;
`;

const SuccessCheckmarkPath = styled.path<{ $type: 'buy' | 'sell' }>`
  fill: none;
  stroke: ${({ $type, theme }) => $type === 'buy' ? theme.colors.gold : '#e74c3c'};
  stroke-width: 3;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 50;
  stroke-dashoffset: 50;
  animation: ${checkmarkDraw} 0.4s ease-out 0.3s forwards;
`;

const SuccessGlowRing = styled.div<{ $type: 'buy' | 'sell' }>`
  position: absolute;
  inset: -10px;
  border-radius: 50%;
  animation: ${successGlow} 1s ease-out;
`;

const SuccessTitle = styled.div<{ $type: 'buy' | 'sell' }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 24px;
  font-weight: 700;
  color: ${({ $type, theme }) => $type === 'buy' ? theme.colors.gold : '#e74c3c'};
  margin-top: 24px;
  animation: ${numberCount} 2s ease-out forwards;
`;

const SuccessDetails = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 14px;
  color: ${({ theme }) => theme.colors.textBase};
  margin-top: 8px;
  text-align: center;
  animation: ${fadeIn} 0.4s ease-out 0.2s both;
`;

const SuccessValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 16px;
  color: ${({ theme }) => theme.colors.textBright};
  margin-top: 4px;
  animation: ${fadeIn} 0.4s ease-out 0.3s both;
`;

const ConfettiContainer = styled.div`
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
`;

const Confetti = styled.div<{ $delay: number; $x: number; $color: string }>`
  position: absolute;
  bottom: 40%;
  left: ${({ $x }) => $x}%;
  width: 8px;
  height: 8px;
  background: ${({ $color }) => $color};
  border-radius: 2px;
  animation: ${confettiFloat} 1.5s ease-out ${({ $delay }) => $delay}s forwards;
  opacity: 0;
  animation-fill-mode: forwards;

  &:nth-child(odd) {
    border-radius: 50%;
  }
`;

const SuccessDoneButton = styled.button`
  margin-top: 32px;
  padding: 14px 48px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 8px;
  color: ${({ theme }) => theme.colors.textBase};
  cursor: pointer;
  transition: all 0.15s ease;
  animation: ${fadeIn} 0.4s ease-out 0.5s both;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

// ============================================================================
// Processing Overlay
// ============================================================================

const ProcessingOverlay = styled.div`
  position: absolute;
  inset: 0;
  background: ${({ theme }) => theme.colors.bgBase};
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px;
  animation: ${modalFadeIn} 0.15s ease-out;
`;

const SpinnerWrapper = styled.div`
  width: 64px;
  height: 64px;
  animation: ${spinnerRotate} 2s linear infinite;
`;

const SpinnerSvg = styled.svg`
  width: 100%;
  height: 100%;
`;

const SpinnerCircle = styled.circle<{ $type: 'buy' | 'sell' }>`
  fill: none;
  stroke: ${({ $type, theme }) => $type === 'buy' ? theme.colors.gold : '#e74c3c'};
  stroke-width: 3;
  stroke-linecap: round;
  animation: ${spinnerDash} 1.5s ease-in-out infinite;
`;

const SpinnerTrack = styled.circle`
  fill: none;
  stroke: ${({ theme }) => theme.colors.borderSubtle};
  stroke-width: 3;
`;

const ProcessingText = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 16px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
  margin-top: 24px;
  animation: ${processingPulse} 1.5s ease-in-out infinite;
`;

const ProcessingSubtext = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-top: 8px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

// ============================================================================
// Helpers
// ============================================================================

interface ChartPoint {
  x: number;
  y: number;
  value: number;
  time: string;
}

interface ChartPathResult {
  line: string;
  area: string;
  points: ChartPoint[];
  lastPoint: ChartPoint | null;
}

// Generate smooth Bezier curve through points (Catmull-Rom to Bezier conversion)
function generateSmoothPath(points: ChartPoint[], tension: number = 0.3): string {
  if (points.length < 2) return '';
  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  }

  let path = `M ${points[0].x} ${points[0].y}`;

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    // Control points for smooth curve
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;

    path += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
  }

  return path;
}

function generateChartPath(
  data: { time: string; value: number }[],
  width: number,
  height: number,
  paddingX: number = 0,
  paddingY: number = 20
): ChartPathResult {
  if (data.length < 2 || width <= 0 || height <= 0) {
    return { line: '', area: '', points: [], lastPoint: null };
  }

  const values = data.map(d => d.value);
  const minValue = Math.min(...values);
  const maxValue = Math.max(...values);
  const valueRange = maxValue - minValue || 1;

  // Add 10% padding to value range for visual breathing room
  const paddedMin = minValue - valueRange * 0.05;
  const paddedMax = maxValue + valueRange * 0.05;
  const paddedRange = paddedMax - paddedMin;

  const chartWidth = width - paddingX * 2;
  const chartHeight = height - paddingY * 2;

  const points: ChartPoint[] = data.map((d, i) => ({
    x: paddingX + (i / (data.length - 1)) * chartWidth,
    y: paddingY + chartHeight - ((d.value - paddedMin) / paddedRange) * chartHeight,
    value: d.value,
    time: d.time,
  }));

  const line = generateSmoothPath(points);

  // Create area path by closing the smooth line to the bottom
  const area = `${line} L ${points[points.length - 1].x} ${height} L ${points[0].x} ${height} Z`;

  return {
    line,
    area,
    points,
    lastPoint: points[points.length - 1]
  };
}

function generateSparklinePath(data: number[], width: number, height: number) {
  if (data.length < 2) return '';

  const minValue = Math.min(...data);
  const maxValue = Math.max(...data);
  const valueRange = maxValue - minValue || 1;

  // Add padding to value range
  const paddedMin = minValue - valueRange * 0.1;
  const paddedMax = maxValue + valueRange * 0.1;
  const paddedRange = paddedMax - paddedMin;

  const points = data.map((d, i) => ({
    x: (i / (data.length - 1)) * width,
    y: height - ((d - paddedMin) / paddedRange) * height,
    value: d,
    time: '',
  }));

  // Use smooth Bezier curves
  return generateSmoothPath(points, 0.2);
}

// ============================================================================
// Component
// ============================================================================

export function Portfolio({ id }: PortfolioProps) {
  const [timeRange, setTimeRange] = useState<TimeRange>('1D');
  const [chartSize, setChartSize] = useState({ width: 0, height: 0 });
  const [hoverPoint, setHoverPoint] = useState<ChartPoint | null>(null);
  const [animateChart, setAnimateChart] = useState(true);
  const [selectedAsset, setSelectedAsset] = useState<Asset | null>(null);
  const [tradeType, setTradeType] = useState<'buy' | 'sell'>('buy');
  const [tradeAmount, setTradeAmount] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [successData, setSuccessData] = useState<{ type: 'buy' | 'sell'; symbol: string; quantity: number; value: number } | null>(null);
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const portfolio = stubPortfolio;

  // Measure chart container
  useEffect(() => {
    const container = chartContainerRef.current;
    if (!container) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      setChartSize({ width: rect.width, height: rect.height });
    };

    updateSize();
    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(container);

    return () => resizeObserver.disconnect();
  }, []);

  // Trigger animation on time range change
  useEffect(() => {
    setAnimateChart(true);
    const timer = setTimeout(() => setAnimateChart(false), 1200);
    return () => clearTimeout(timer);
  }, [timeRange]);

  const chartData = stubHistoricalData[timeRange];
  const chartPath = useMemo(() =>
    generateChartPath(chartData, chartSize.width, chartSize.height),
    [chartData, chartSize.width, chartSize.height]
  );

  const isPositive = portfolio.dayChange >= 0;
  const timeRanges: TimeRange[] = ['1D', '1W', '1M', '3M', '1Y', 'ALL'];

  const formatPrice = (value: number) => {
    if (value === 0) return '—';
    return value.toLocaleString('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
    });
  };

  const formatPercent = (value: number) => {
    const sign = value >= 0 ? '+' : '';
    return `${sign}${value.toFixed(2)}%`;
  };

  // Trade modal handlers
  const openTradeModal = useCallback((asset: Asset) => {
    setSelectedAsset(asset);
    setTradeType(asset.quantity > 0 ? 'sell' : 'buy');
    setTradeAmount('');
  }, []);

  const closeTradeModal = useCallback(() => {
    setSelectedAsset(null);
    setTradeAmount('');
    setIsProcessing(false);
    setShowSuccess(false);
    setSuccessData(null);
  }, []);

  const executeTrade = useCallback(() => {
    if (!selectedAsset) return;

    const qty = parseFloat(tradeAmount) || 0;
    const val = qty * selectedAsset.price;

    // Show processing spinner first
    setIsProcessing(true);

    // After brief processing delay, show success
    setTimeout(() => {
      setIsProcessing(false);
      setSuccessData({
        type: tradeType,
        symbol: selectedAsset.symbol,
        quantity: qty,
        value: val,
      });
      setShowSuccess(true);
      setTradeAmount('');
    }, 1200);
  }, [selectedAsset, tradeType, tradeAmount]);

  const handleTradeAmountChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    // Only allow numbers and decimals
    if (value === '' || /^\d*\.?\d*$/.test(value)) {
      setTradeAmount(value);
    }
  }, []);

  const setQuickAmount = useCallback((percent: number) => {
    if (!selectedAsset) return;
    if (tradeType === 'sell') {
      const amount = Math.floor(selectedAsset.quantity * percent) / 100;
      setTradeAmount(amount.toString());
    } else {
      const maxBuy = Math.floor((portfolio.buyingPower / selectedAsset.price) * percent) / 100;
      setTradeAmount(maxBuy.toFixed(selectedAsset.price < 100 ? 2 : 0));
    }
  }, [selectedAsset, tradeType, portfolio.buyingPower]);

  // Calculate trade preview
  const tradeQuantity = parseFloat(tradeAmount) || 0;
  const tradeValue = selectedAsset ? tradeQuantity * selectedAsset.price : 0;
  const canTrade = selectedAsset && tradeQuantity > 0 && (
    tradeType === 'buy'
      ? tradeValue <= portfolio.buyingPower
      : tradeQuantity <= selectedAsset.quantity
  );

  // Handle chart hover
  const handleChartMouseMove = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (!chartPath.points.length) return;

    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const x = e.clientX - rect.left;

    // Find closest point
    let closest = chartPath.points[0];
    let minDist = Math.abs(closest.x - x);

    for (const point of chartPath.points) {
      const dist = Math.abs(point.x - x);
      if (dist < minDist) {
        minDist = dist;
        closest = point;
      }
    }

    setHoverPoint(closest);
  }, [chartPath.points]);

  const handleChartMouseLeave = useCallback(() => {
    setHoverPoint(null);
  }, []);

  // Display value (hovered or current)
  const displayValue = hoverPoint?.value ?? portfolio.totalValue;
  const displayTime = hoverPoint?.time ?? null;

  return (
    <Container>
      <ScrollArea>
        {/* Hero - Portfolio Value & Chart */}
        <HeroSection>
          <PortfolioValue>{formatPrice(displayValue)}</PortfolioValue>
          <PortfolioChange $positive={isPositive}>
            <ChangeArrow $positive={isPositive}>→</ChangeArrow>
            {hoverPoint ? (
              <span>{displayTime}</span>
            ) : (
              <>{formatPrice(Math.abs(portfolio.dayChange))} ({formatPercent(portfolio.dayChangePercent)}) today</>
            )}
          </PortfolioChange>

          <ChartContainer ref={chartContainerRef}>
            {chartSize.width > 0 && (
              <>
                <ChartSvg
                  viewBox={`0 0 ${chartSize.width} ${chartSize.height}`}
                  preserveAspectRatio="none"
                  onMouseMove={handleChartMouseMove}
                  onMouseLeave={handleChartMouseLeave}
                  style={{ cursor: 'crosshair' }}
                >
                  <defs>
                    <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={isPositive ? '#d4a84b' : '#e74c3c'} stopOpacity="0.5" />
                      <stop offset="70%" stopColor={isPositive ? '#d4a84b' : '#e74c3c'} stopOpacity="0.1" />
                      <stop offset="100%" stopColor={isPositive ? '#d4a84b' : '#e74c3c'} stopOpacity="0" />
                    </linearGradient>
                  </defs>

                  {/* Gradient fill */}
                  <ChartGradient d={chartPath.area} $positive={isPositive} $animate={animateChart} />

                  {/* Glow layer */}
                  <ChartPath
                    d={chartPath.line}
                    $positive={isPositive}
                    $glow
                    style={{ strokeWidth: 4, opacity: 0.4 }}
                  />

                  {/* Main line */}
                  <ChartPath
                    d={chartPath.line}
                    $positive={isPositive}
                    $animate={animateChart}
                    pathLength="1"
                  />

                  {/* Hover line */}
                  {hoverPoint && (
                    <ChartHoverLine
                      x1={hoverPoint.x}
                      y1={0}
                      x2={hoverPoint.x}
                      y2={chartSize.height}
                    />
                  )}

                  {/* End dot or hover dot */}
                  {(hoverPoint || chartPath.lastPoint) && (
                    <ChartDot
                      cx={hoverPoint?.x ?? chartPath.lastPoint!.x}
                      cy={hoverPoint?.y ?? chartPath.lastPoint!.y}
                      r={hoverPoint ? 6 : 5}
                      $positive={isPositive}
                    />
                  )}
                </ChartSvg>

                {/* Tooltip */}
                {hoverPoint && (
                  <ChartTooltip
                    $x={hoverPoint.x}
                    $y={hoverPoint.y}
                    $visible={true}
                  >
                    <TooltipValue>{formatPrice(hoverPoint.value)}</TooltipValue>
                    <TooltipTime>{hoverPoint.time}</TooltipTime>
                  </ChartTooltip>
                )}
              </>
            )}
          </ChartContainer>
        </HeroSection>

        {/* Time Range Selector */}
        <TimeRangeRow>
          {timeRanges.map(range => (
            <TimeButton
              key={range}
              $active={timeRange === range}
              onClick={() => setTimeRange(range)}
            >
              {range}
            </TimeButton>
          ))}
        </TimeRangeRow>

        {/* Stats */}
        <StatsRow>
          <StatCard>
            <StatLabel>Buying Power</StatLabel>
            <StatValue>{formatPrice(portfolio.buyingPower)}</StatValue>
          </StatCard>
          <StatCard>
            <StatLabel>Total Return</StatLabel>
            <StatValue style={{ color: portfolio.totalChange >= 0 ? '#d4a84b' : '#e74c3c' }}>
              {formatPercent(portfolio.totalChangePercent)}
            </StatValue>
          </StatCard>
        </StatsRow>

        {/* Holdings */}
        <SectionHeader>
          <SectionTitle>Holdings</SectionTitle>
          <SectionAction>View All</SectionAction>
        </SectionHeader>
        <AssetList>
          {stubAssets.map(asset => {
            const sparkline = generateSparklinePath(asset.sparkline, 60, 32);
            const assetPositive = asset.changePercent24h >= 0;

            return (
              <AssetItem key={asset.id} onClick={() => openTradeModal(asset)}>
                <AssetIcon $type={asset.type}>
                  {asset.symbol.slice(0, 2)}
                </AssetIcon>
                <AssetInfo>
                  <AssetSymbol>
                    {asset.symbol}
                    {asset.isVerified && <VerifiedBadge>◆</VerifiedBadge>}
                  </AssetSymbol>
                  <AssetName>
                    {asset.quantity > 1 ? `${asset.quantity} × ` : ''}{asset.name}
                  </AssetName>
                </AssetInfo>
                {asset.price > 0 && (
                  <SparklineContainer>
                    <SparklineSvg viewBox="0 0 60 32" preserveAspectRatio="none">
                      <SparklinePath d={sparkline} $positive={assetPositive} />
                    </SparklineSvg>
                  </SparklineContainer>
                )}
                <AssetPrices>
                  <AssetPrice>
                    {asset.value > 0 ? formatPrice(asset.value) : `+${formatPrice(asset.totalReturn)}`}
                  </AssetPrice>
                  <AssetChange $positive={asset.totalReturnPercent >= 0}>
                    {formatPercent(asset.totalReturnPercent)}
                  </AssetChange>
                </AssetPrices>
              </AssetItem>
            );
          })}
        </AssetList>

        {/* Watchlist */}
        <SectionHeader>
          <SectionTitle>Watchlist</SectionTitle>
          <SectionAction>Edit</SectionAction>
        </SectionHeader>
        <WatchlistGrid>
          {stubWatchlist.map(item => {
            const positive = item.changePercent24h >= 0;
            return (
              <WatchlistCard key={item.id}>
                <WatchlistSymbol>{item.symbol}</WatchlistSymbol>
                <WatchlistPrice>{formatPrice(item.price)}</WatchlistPrice>
                <WatchlistChange $positive={positive}>
                  {formatPercent(item.changePercent24h)}
                </WatchlistChange>
              </WatchlistCard>
            );
          })}
        </WatchlistGrid>

        {/* News */}
        <SectionHeader>
          <SectionTitle>News</SectionTitle>
          <SectionAction>See All</SectionAction>
        </SectionHeader>
        <NewsList>
          {stubNews.map(news => (
            <NewsItem key={news.id}>
              <NewsTitle>{news.title}</NewsTitle>
              <NewsMeta>
                {news.symbol && <NewsSymbol>{news.symbol}</NewsSymbol>}
                <span>{news.source}</span>
                <span>·</span>
                <span>{news.time}</span>
              </NewsMeta>
            </NewsItem>
          ))}
        </NewsList>

        {/* Bottom padding */}
        <div style={{ height: 24 }} />
      </ScrollArea>

      {/* Trade Modal */}
      {selectedAsset && (
        <ModalOverlay onClick={closeTradeModal}>
          <ModalContent onClick={(e) => e.stopPropagation()}>
            <ModalHeader>
              <ModalAssetInfo>
                <ModalAssetIcon $type={selectedAsset.type}>
                  {selectedAsset.symbol.slice(0, 2)}
                </ModalAssetIcon>
                <ModalAssetDetails>
                  <ModalAssetSymbol>
                    {selectedAsset.symbol}
                    {selectedAsset.isVerified && <VerifiedBadge>◆</VerifiedBadge>}
                  </ModalAssetSymbol>
                  <ModalAssetName>{selectedAsset.name}</ModalAssetName>
                </ModalAssetDetails>
              </ModalAssetInfo>
              <ModalCloseButton onClick={closeTradeModal}>×</ModalCloseButton>
            </ModalHeader>

            <TradeTabs>
              <TradeTab
                $active={tradeType === 'buy'}
                $type="buy"
                onClick={() => setTradeType('buy')}
              >
                Buy
              </TradeTab>
              <TradeTab
                $active={tradeType === 'sell'}
                $type="sell"
                onClick={() => setTradeType('sell')}
                disabled={selectedAsset.quantity === 0}
              >
                Sell
              </TradeTab>
            </TradeTabs>

            <TradeBody>
              <TradeInputGroup>
                <TradeInputLabel>
                  {tradeType === 'buy' ? 'Amount to Buy' : 'Amount to Sell'}
                </TradeInputLabel>
                <TradeInputWrapper>
                  <TradeInput
                    type="text"
                    inputMode="decimal"
                    placeholder="0"
                    value={tradeAmount}
                    onChange={handleTradeAmountChange}
                    autoFocus
                  />
                  <TradeInputSuffix>{selectedAsset.symbol}</TradeInputSuffix>
                </TradeInputWrapper>
                <QuickAmounts>
                  <QuickAmountButton onClick={() => setQuickAmount(25)}>25%</QuickAmountButton>
                  <QuickAmountButton onClick={() => setQuickAmount(50)}>50%</QuickAmountButton>
                  <QuickAmountButton onClick={() => setQuickAmount(75)}>75%</QuickAmountButton>
                  <QuickAmountButton onClick={() => setQuickAmount(100)}>Max</QuickAmountButton>
                </QuickAmounts>
              </TradeInputGroup>

              <TradePreview>
                <TradePreviewRow>
                  <TradePreviewLabel>Market Price</TradePreviewLabel>
                  <TradePreviewValue>{formatPrice(selectedAsset.price)}</TradePreviewValue>
                </TradePreviewRow>
                <TradePreviewRow>
                  <TradePreviewLabel>
                    {tradeType === 'buy' ? 'Total Cost' : 'Total Value'}
                  </TradePreviewLabel>
                  <TradePreviewValue $highlight>{formatPrice(tradeValue)}</TradePreviewValue>
                </TradePreviewRow>
              </TradePreview>

              <TradeButton
                $type={tradeType}
                disabled={!canTrade}
                onClick={executeTrade}
              >
                {tradeType === 'buy' ? 'Buy' : 'Sell'} {selectedAsset.symbol}
              </TradeButton>
            </TradeBody>

            <TradeFooter>
              <TradeFooterLabel>
                {tradeType === 'buy' ? 'Buying Power' : 'Available'}
              </TradeFooterLabel>
              <TradeFooterValue>
                {tradeType === 'buy'
                  ? formatPrice(portfolio.buyingPower)
                  : `${selectedAsset.quantity} ${selectedAsset.symbol}`
                }
              </TradeFooterValue>
            </TradeFooter>

            {/* Processing Overlay */}
            {isProcessing && (
              <ProcessingOverlay>
                <SpinnerWrapper>
                  <SpinnerSvg viewBox="0 0 50 50">
                    <SpinnerTrack cx="25" cy="25" r="20" />
                    <SpinnerCircle $type={tradeType} cx="25" cy="25" r="20" />
                  </SpinnerSvg>
                </SpinnerWrapper>
                <ProcessingText>Processing Trade</ProcessingText>
                <ProcessingSubtext>Verifying transaction...</ProcessingSubtext>
              </ProcessingOverlay>
            )}

            {/* Success Overlay */}
            {showSuccess && successData && (
              <SuccessOverlay>
                <ConfettiContainer>
                  {[...Array(12)].map((_, i) => (
                    <Confetti
                      key={i}
                      $delay={i * 0.05}
                      $x={10 + (i * 7)}
                      $color={['#d4a84b', '#6b8cbe', '#a67c35', '#4a6fa5'][i % 4]}
                    />
                  ))}
                </ConfettiContainer>

                <SuccessIconWrapper>
                  <SuccessGlowRing $type={successData.type} />
                  <SuccessCircle viewBox="0 0 56 56">
                    <SuccessCirclePath
                      $type={successData.type}
                      cx="28"
                      cy="28"
                      r="26"
                    />
                  </SuccessCircle>
                  <SuccessCheckmark viewBox="0 0 24 24">
                    <SuccessCheckmarkPath
                      $type={successData.type}
                      d="M5 13l4 4L19 7"
                    />
                  </SuccessCheckmark>
                </SuccessIconWrapper>

                <SuccessTitle $type={successData.type}>
                  {successData.type === 'buy' ? 'Purchased!' : 'Sold!'}
                </SuccessTitle>
                <SuccessDetails>
                  {successData.quantity} {successData.symbol}
                </SuccessDetails>
                <SuccessValue>
                  {formatPrice(successData.value)}
                </SuccessValue>

                <SuccessDoneButton onClick={closeTradeModal}>
                  Done
                </SuccessDoneButton>
              </SuccessOverlay>
            )}
          </ModalContent>
        </ModalOverlay>
      )}
    </Container>
  );
}
