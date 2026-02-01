'use client';

import { useState, useMemo, useEffect, useRef, type DragEvent, type ReactElement } from 'react';
import styled, { keyframes } from 'styled-components';
import { TrustBadge } from '@/components/shared/TrustBadge';
import { LabeledProgressBlocks, ProgressBlocks } from '@/components/shared/ProgressBlocks';
import { CouncilGlyph, FileGlyph, FolderGlyph, LedgerGlyph, VaultGlyph } from '@/components/icons/BackbayGlyphs';
import { stubVaultState, stubTierUpgradeRequirements } from './stubData';
import { useVaultStore } from '@/state/vaultStore';
import { useAuthStore } from '@/state/authStore';
import { useVaultRealtime } from '@/hooks/useVaultRealtime';
import { useVirtualRows } from '@/hooks/useVirtualRows';
import { vaultApi } from '@/lib/api/vault';
import type { CouncilVoteRecord, ManifestEntry, VaultProposalType, VaultRole } from '@/types/vault';

// ============================================================================
// Animations
// ============================================================================

const shimmer = keyframes`
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
`;

const MANIFEST_ROW_HEIGHT = 52;

// ============================================================================
// Styled Components
// ============================================================================

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgBase};
  overflow: hidden;
`;

const Header = styled.header`
  padding: 16px 20px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
`;

const HeaderTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const TitleRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const Icon = styled.div`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: ${({ theme }) => theme.colors.gold};
`;

const Title = styled.h1`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.lg};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0;
`;

// Tab Navigation
const TabBar = styled.div`
  display: flex;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
  padding: 0 16px;
`;

const Tab = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 20px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.textDim};
  background: transparent;
  border: none;
  border-bottom: 2px solid ${({ $active, theme }) =>
    $active ? theme.colors.gold : 'transparent'};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

const SubTabBar = styled.div`
  display: flex;
  gap: 4px;
  margin-bottom: 16px;
`;

const SubTab = styled.button<{ $active: boolean }>`
  padding: 8px 14px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.textDim};
  background: ${({ $active, theme }) =>
    $active ? theme.colors.bgRaised : 'transparent'};
  border: 1px solid ${({ $active, theme }) =>
    $active ? theme.colors.goldDim : theme.colors.borderSubtle};
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    color: ${({ theme }) => theme.colors.textBright};
    border-color: ${({ theme }) => theme.colors.goldDim};
  }
`;

// Content Area
const ContentArea = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 20px;

  &::-webkit-scrollbar {
    width: 6px;
  }
  &::-webkit-scrollbar-track {
    background: ${({ theme }) => theme.colors.bgVoid};
  }
  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
  }
`;

// Cards Grid
const CardsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
  margin-bottom: 24px;
`;

const Card = styled.div`
  padding: 20px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
`;

const CardTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0 0 16px 0;
`;

const CardValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes['2xl']};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.gold};
`;

const CardUnit = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme }) => theme.colors.textDim};
  margin-left: 4px;
`;

const CardSubtext = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  margin-top: 8px;
`;

const ButtonsRow = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 16px;
`;

const PrimaryButton = styled.button`
  flex: 1;
  padding: 10px 16px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.bgVoid};
  background: ${({ theme }) => theme.colors.gold};
  border: none;
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    filter: brightness(1.15);
  }
`;

const SecondaryButton = styled.button`
  flex: 1;
  padding: 10px 16px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

// Cooldown Section
const CooldownSection = styled.div`
  margin-bottom: 24px;
`;

const SectionTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0 0 12px 0;
`;

const CooldownCard = styled.div`
  padding: 16px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
`;

const CooldownInfo = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
`;

const CooldownLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

const CooldownTime = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.steelBright};
`;

const ProgressBarContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const ProgressPercent = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  min-width: 64px;
`;

// Limits Section
const LimitsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
`;

const LimitCard = styled.div`
  padding: 16px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
`;

const LimitHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
`;

const LimitLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const LimitValue = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

// Slashing Section
const SlashingCard = styled(Card)`
  grid-column: span 2;
  border-color: ${({ theme }) => theme.colors.borderMid};
`;

const SlashingRow = styled.div`
  display: flex;
  align-items: center;
  gap: 24px;
`;

const SlashingItem = styled.div`
  display: flex;
  flex-direction: column;
`;

const SlashingLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
`;

const SlashingValue = styled.span<{ $warning?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme, $warning }) =>
    $warning ? '#c9a227' : theme.colors.textBase};
`;

// Upgrade Section
const UpgradeCard = styled.div`
  margin-top: 24px;
  padding: 20px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.goldDim};
  border-radius: 2px;
`;

const UpgradeHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
`;

const UpgradeTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0;
`;

const TierRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
`;

const RequirementsList = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;
`;

const RequirementItem = styled.li<{ $met: boolean }>`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};

  &:last-child {
    border-bottom: none;
  }
`;

const RequirementCheck = styled.span<{ $met: boolean }>`
  font-size: 14px;
  color: ${({ $met, theme }) =>
    $met ? '#2ecc71' : theme.colors.textMuted};
`;

const RequirementLabel = styled.span`
  flex: 1;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

const RequirementProgress = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
`;

const UpgradeButton = styled.button`
  width: 100%;
  padding: 12px;
  margin-top: 16px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  cursor: not-allowed;
  opacity: 0.6;
`;

// Footer
const Footer = styled.footer`
  padding: 10px 20px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const FooterItem = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

// Manifest + Council Panels
const Panel = styled.section`
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  padding: 14px;
  position: relative;
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    inset: 8px;
    border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
    opacity: 0.25;
    pointer-events: none;
  }
`;

const PanelTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0 0 12px 0;
`;

const ManifestLayout = styled.div`
  display: grid;
  grid-template-columns: minmax(180px, 220px) minmax(0, 1fr) minmax(200px, 240px);
  gap: 16px;
  align-items: start;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
`;

const RealmList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const RealmButton = styled.button<{ $active: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  text-align: left;
  border-radius: 2px;
  border: 1px solid
    ${({ $active, theme }) =>
      $active ? theme.colors.goldDim : theme.colors.borderSubtle};
  background: ${({ $active, theme }) =>
    $active ? theme.colors.bgRaised : 'transparent'};
  color: ${({ theme }) => theme.colors.textBright};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.goldDim};
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const RealmHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const RealmStatusDot = styled.span<{ $status: string }>`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ $status, theme }) => {
    if ($status === 'active') return theme.colors.gold;
    if ($status === 'building') return theme.colors.steelBright;
    return theme.colors.textMuted;
  }};
  box-shadow: ${({ $status, theme }) =>
    $status === 'active' ? `0 0 8px ${theme.colors.goldGlow}` : 'none'};
`;

const RealmName = styled.div`
  font-family: ${({ theme }) => theme.fonts.displayOrnate};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  letter-spacing: 0.12em;
  text-transform: uppercase;
`;

const RealmMeta = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ManifestPanel = styled(Panel)`
  background:
    linear-gradient(160deg, rgba(212, 168, 75, 0.05), transparent 45%),
    repeating-linear-gradient(
      90deg,
      rgba(255, 255, 255, 0.04) 0,
      rgba(255, 255, 255, 0.04) 1px,
      transparent 1px,
      transparent 12px
    ),
    ${({ theme }) => theme.colors.bgVoid};
`;

const ManifestHeaderRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
`;

const ManifestTitle = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const ManifestName = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.base};
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0;
`;

const ManifestSubline = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ManifestActions = styled.div`
  display: flex;
  gap: 8px;
`;

const ManifestToolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
`;

const SearchInput = styled.input`
  flex: 1;
  padding: 6px 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  outline: none;

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }
`;

const SearchStatus = styled.span<{ $error?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ $error, theme }) => ($error ? theme.colors.crimson : theme.colors.textMuted)};
`;

const Breadcrumbs = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
`;

const BreadcrumbButton = styled.button<{ $active?: boolean }>`
  padding: 4px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ $active, theme }) => ($active ? theme.colors.gold : theme.colors.textDim)};
  background: ${({ $active, theme }) => ($active ? theme.colors.bgRaised : 'transparent')};
  border: 1px solid ${({ $active, theme }) => ($active ? theme.colors.goldDim : theme.colors.borderSubtle)};
  border-radius: 2px;
  cursor: pointer;

  &:hover {
    color: ${({ theme }) => theme.colors.textBright};
    border-color: ${({ theme }) => theme.colors.goldDim};
  }
`;

const TreeList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 8px;
`;

const TreeItem = styled.button<{ $active?: boolean; $depth?: number }>`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  padding-left: ${({ $depth }) => 8 + ($depth ?? 0) * 12}px;
  background: ${({ $active, theme }) => ($active ? theme.colors.bgRaised : 'transparent')};
  border: 1px solid ${({ $active, theme }) => ($active ? theme.colors.goldDim : 'transparent')};
  border-radius: 2px;
  color: ${({ $active, theme }) => ($active ? theme.colors.textBright : theme.colors.textDim)};
  cursor: pointer;
  text-align: left;

  &:hover {
    border-color: ${({ theme }) => theme.colors.borderMid};
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

const RoleBadge = styled.span<{ $role: string }>`
  padding: 2px 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border-radius: 2px;
  border: 1px solid
    ${({ $role, theme }) => {
      if ($role === 'owner') return theme.colors.goldDim;
      if ($role === 'steward') return theme.colors.steelBright;
      if ($role === 'council') return theme.colors.gold;
      return theme.colors.borderMid;
    }};
  color: ${({ $role, theme }) => {
    if ($role === 'owner') return theme.colors.gold;
    if ($role === 'steward') return theme.colors.steelBright;
    if ($role === 'council') return theme.colors.gold;
    return theme.colors.textDim;
  }};
`;

const MemberList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const MemberRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.06em;
  color: ${({ theme }) => theme.colors.textDim};
`;

const InviteForm = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
`;

const InviteInput = styled.input`
  padding: 6px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.06em;
  color: ${({ theme }) => theme.colors.textBright};
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
`;

const InviteSelect = styled.select`
  padding: 6px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.06em;
  color: ${({ theme }) => theme.colors.textBright};
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
`;

const AuditList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.06em;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const AuditRow = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-bottom: 6px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const EntryDetails = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.06em;
  color: ${({ theme }) => theme.colors.textDim};
`;

const EntryNotice = styled.div<{ $error?: boolean }>`
  margin-top: 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ $error, theme }) => ($error ? theme.colors.crimson : theme.colors.textMuted)};
`;

const VersionList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const VersionRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.06em;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const VersionMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
`;

const VersionTag = styled.span`
  padding: 2px 6px;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: ${({ theme }) => theme.colors.textDim};
`;

const VersionActions = styled.div`
  display: flex;
  gap: 6px;
`;

const VersionButton = styled.button`
  padding: 4px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colors.goldDim};
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

const ActionButton = styled.button`
  padding: 6px 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.goldDim};
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

const InlineRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
`;

const InlineSelect = styled.select`
  padding: 6px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.06em;
  color: ${({ theme }) => theme.colors.textBright};
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
`;

const ManifestTableHeader = styled.div`
  margin-bottom: 8px;
`;

const ManifestTableViewport = styled.div`
  max-height: clamp(260px, 42vh, 520px);
  overflow-y: auto;
  padding-right: 6px;
  scrollbar-gutter: stable;
`;

const ManifestTable = styled.div`
  position: relative;
  width: 100%;
`;

const ManifestRow = styled.div<{ $header?: boolean; $selected?: boolean; $virtual?: boolean }>`
  display: grid;
  grid-template-columns: 1.6fr 0.6fr 0.6fr 0.6fr 0.6fr;
  gap: 10px;
  align-items: center;
  padding: ${({ $header }) => ($header ? '6px 10px' : '10px')};
  min-height: ${({ $header }) => ($header ? 'auto' : `${MANIFEST_ROW_HEIGHT}px`)};
  ${({ $virtual }) =>
    $virtual
      ? `\n        position: absolute;\n        left: 0;\n        right: 0;\n        height: ${MANIFEST_ROW_HEIGHT}px;\n      `
      : ''};
  border: 1px solid ${({ $selected, theme }) =>
    $selected ? theme.colors.goldDim : theme.colors.borderSubtle};
  background: ${({ $header, $selected, theme }) =>
    $header ? 'transparent' : $selected ? theme.colors.bgRaised : theme.colors.bgSurface};
  font-family: ${({ $header, theme }) =>
    $header ? theme.fonts.mono : theme.fonts.body};
  font-size: ${({ $header, theme }) =>
    $header ? theme.fontSizes.xs : theme.fontSizes.sm};
  text-transform: ${({ $header }) => ($header ? 'uppercase' : 'none')};
  letter-spacing: ${({ $header }) => ($header ? '0.08em' : '0')};
  color: ${({ $header, theme }) =>
    $header ? theme.colors.textMuted : theme.colors.textBase};
  cursor: ${({ $header }) => ($header ? 'default' : 'pointer')};
  box-sizing: border-box;
  overflow: hidden;

  &:hover {
    background: ${({ $header, theme }) =>
      $header ? 'transparent' : theme.colors.bgRaised};
  }
`;

const ManifestNameCell = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: nowrap;
  min-width: 0;
  color: ${({ theme }) => theme.colors.textBright};
`;

const ManifestNameText = styled.span`
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
`;

const ManifestEmpty = styled.div`
  padding: 24px;
  text-align: center;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  border: 1px dashed ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
`;

const EntryKind = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const AccessBadge = styled.span<{ $access: string }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 4px 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border-radius: 2px;
  border: 1px solid
    ${({ $access, theme }) => {
      if ($access === 'council') return theme.colors.goldDim;
      if ($access === 'steward') return theme.colors.steelBright;
      return theme.colors.borderMid;
    }};
  color: ${({ $access, theme }) => {
    if ($access === 'council') return theme.colors.gold;
    if ($access === 'steward') return theme.colors.steelBright;
    return theme.colors.textDim;
  }};
  background: ${({ $access }) =>
    $access === 'council' ? 'rgba(212, 168, 75, 0.1)' : 'transparent'};
`;

const SealBadge = styled.span`
  padding: 2px 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
  border: 1px dashed ${({ theme }) => theme.colors.goldDim};
  border-radius: 2px;
`;

const VersionBadge = styled.span`
  padding: 2px 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
`;

const RealmStats = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const StatRow = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const StatLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const StatValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBright};
`;

const SigilList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

const SigilPill = styled.span`
  padding: 4px 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
`;

const CouncilGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
`;

const CouncilCard = styled(Panel)`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const CouncilHeader = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const CouncilTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.base};
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
`;

const CouncilMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const CouncilLine = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const CouncilActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const VoteHistory = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 6px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const VoteHistoryRow = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 8px;
`;

const CouncilStatus = styled.span<{ $status: string }>`
  padding: 2px 6px;
  border-radius: 2px;
  border: 1px solid
    ${({ $status, theme }) => {
      if ($status === 'passed') return theme.colors.steelBright;
      if ($status === 'failed') return theme.colors.crimson;
      if ($status === 'expired') return theme.colors.borderMid;
      return theme.colors.goldDim;
    }};
  color: ${({ $status, theme }) => {
    if ($status === 'passed') return theme.colors.steelBright;
    if ($status === 'failed') return theme.colors.crimson;
    if ($status === 'expired') return theme.colors.textMuted;
    return theme.colors.gold;
  }};
`;

const CouncilPanel = styled(Panel)`
  margin-bottom: 16px;
`;

const CouncilForm = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const FormRow = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 0.6fr);
  gap: 12px;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
`;

const FormField = styled.label`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const FieldLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const FieldInput = styled.input`
  padding: 8px 10px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textBright};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.goldDim};
  }
`;

const FieldSelect = styled.select`
  padding: 8px 10px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textBright};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.goldDim};
  }
`;

const FormActions = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
`;

const FormNote = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const VoteRow = styled.div`
  display: flex;
  gap: 8px;
`;

const VoteButton = styled.button<{ $intent?: 'for' | 'against' }>`
  flex: 1;
  padding: 8px 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  background: transparent;
  border: 1px solid ${({ $intent, theme }) => {
    if ($intent === 'for') return theme.colors.goldDim;
    if ($intent === 'against') return theme.colors.crimsonDim;
    return theme.colors.borderMid;
  }};
  border-radius: 2px;
  color: ${({ $intent, theme }) => {
    if ($intent === 'for') return theme.colors.gold;
    if ($intent === 'against') return theme.colors.crimson;
    return theme.colors.textDim;
  }};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ $intent, theme }) => {
      if ($intent === 'for') return theme.colors.gold;
      if ($intent === 'against') return theme.colors.crimson;
      return theme.colors.borderMid;
    }};
    color: ${({ theme }) => theme.colors.textBright};
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }
`;

// ============================================================================
// Component
// ============================================================================

type PrimaryTab = 'manifest' | 'ledger' | 'council';
type LedgerTab = 'collateral' | 'staking' | 'limits';

const TENANT_LABEL = 'Realm';
const TENANT_PLURAL = 'Realms';

interface VaultProps {
  id: string;
}

interface ManifestRowsProps {
  entries: ManifestEntry[];
  selectedEntryId: string | null;
  emptyLabel?: string;
  onSelect: (entryId: string) => void;
  onOpenFolder: (entryId: string) => void;
  onDragStart: (event: DragEvent<HTMLDivElement>, entryId: string) => void;
  onFolderDrop: (event: DragEvent<HTMLElement>, folderId: string | null) => void;
}

function ManifestRows({
  entries,
  selectedEntryId,
  emptyLabel,
  onSelect,
  onOpenFolder,
  onDragStart,
  onFolderDrop,
}: ManifestRowsProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const { start, end, totalHeight } = useVirtualRows({
    containerRef: viewportRef,
    itemCount: entries.length,
    rowHeight: MANIFEST_ROW_HEIGHT,
    overscan: 6,
  });

  const slice = entries.slice(start, end);

  if (entries.length === 0) {
    return <ManifestEmpty>{emptyLabel ?? 'No entries found'}</ManifestEmpty>;
  }

  return (
    <ManifestTableViewport ref={viewportRef}>
      <ManifestTable style={{ height: totalHeight }}>
        {slice.map((entry, index) => {
          const absoluteIndex = start + index;
          const top = absoluteIndex * MANIFEST_ROW_HEIGHT;
          return (
            <ManifestRow
              key={entry.id}
              $selected={entry.id === selectedEntryId}
              $virtual
              style={{ top }}
              onClick={() => onSelect(entry.id)}
              onDoubleClick={() => entry.kind === 'folder' && onOpenFolder(entry.id)}
              draggable={!entry.sealed}
              onDragStart={(event) => onDragStart(event, entry.id)}
              onDragOver={(event) => entry.kind === 'folder' && event.preventDefault()}
              onDrop={(event) => entry.kind === 'folder' && onFolderDrop(event, entry.id)}
            >
              <ManifestNameCell>
                {entry.kind === 'folder' ? (
                  <FolderGlyph size={14} />
                ) : (
                  <FileGlyph size={14} />
                )}
                <ManifestNameText title={entry.name}>{entry.name}</ManifestNameText>
                <VersionBadge>v{entry.version}</VersionBadge>
                {entry.sealed && <SealBadge>Sealed</SealBadge>}
              </ManifestNameCell>
              <EntryKind>{entry.kind}</EntryKind>
              <span>{entry.size}</span>
              <span>{entry.updatedAt}</span>
              <AccessBadge $access={entry.access}>
                {entry.access}
              </AccessBadge>
            </ManifestRow>
          );
        })}
      </ManifestTable>
    </ManifestTableViewport>
  );
}

export function Vault({ id }: VaultProps) {
  const [activeTab, setActiveTab] = useState<PrimaryTab>('manifest');
  const [activeLedgerTab, setActiveLedgerTab] = useState<LedgerTab>('collateral');
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ManifestEntry[] | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [moveTargetId, setMoveTargetId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadVersionGroupId, setUploadVersionGroupId] = useState<string | null>(null);
  const [proposalTitle, setProposalTitle] = useState('');
  const [proposalRealmId, setProposalRealmId] = useState('');
  const [proposalQuorum, setProposalQuorum] = useState(90);
  const [proposalType, setProposalType] = useState<VaultProposalType>('seal_entry');
  const [proposalTargetEntryId, setProposalTargetEntryId] = useState('');
  const [proposalTargetUserId, setProposalTargetUserId] = useState('');
  const [proposalTargetRole, setProposalTargetRole] = useState<VaultRole>('viewer');
  const [invitee, setInvitee] = useState('');
  const [inviteRole, setInviteRole] = useState<VaultRole>('viewer');
  const [proposalVoteHistory, setProposalVoteHistory] = useState<Record<string, CouncilVoteRecord[]>>({});
  const [votesLoadingId, setVotesLoadingId] = useState<string | null>(null);
  const [executeLoadingId, setExecuteLoadingId] = useState<string | null>(null);
  const {
    realms,
    activeRealmId,
    setActiveRealmId,
    members,
    invites,
    auditLog,
    createEntry,
    updateEntry,
    deleteEntry,
    createUploadSession,
    proposals,
    createProposal,
    refreshProposals,
    upsertProposal,
    castVote,
    voteRegistry,
    hydrate,
    loadRealmDetails,
    inviteMember,
    acceptInvite,
  } = useVaultStore((state) => state);
  const { user, isAuthenticated } = useAuthStore();
  const vault = stubVaultState;
  const activeRealm =
    realms.find((realm) => realm.id === activeRealmId) ?? realms[0];
  const voterId = user?.walletAddress ?? user?.id ?? '';

  useVaultRealtime({ realmId: activeRealmId || null, enabled: isAuthenticated });

  useEffect(() => {
    if (!proposalRealmId && activeRealmId) {
      setProposalRealmId(activeRealmId);
    }
  }, [activeRealmId, proposalRealmId]);

  useEffect(() => {
    setSelectedEntryId(null);
    setCurrentFolderId(null);
    setSearchQuery('');
    setSearchResults(null);
    setSearchError(null);
    setDownloadError(null);
    if (activeRealmId) {
      void loadRealmDetails(activeRealmId);
    }
  }, [activeRealmId, loadRealmDetails]);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    setSelectedEntryId(null);
    setRenameDraft('');
    setMoveTargetId(null);
  }, [currentFolderId]);

  useEffect(() => {
    if (!activeRealmId) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults(null);
      setSearchLoading(false);
      setSearchError(null);
      return;
    }

    const timeout = window.setTimeout(async () => {
      setSearchLoading(true);
      setSearchError(null);
      try {
        const results = await vaultApi.searchEntries(activeRealmId, {
          query: trimmed,
          ancestorId: currentFolderId ?? null,
          limit: 200,
        });
        setSearchResults(results);
      } catch (error) {
        setSearchResults(null);
        setSearchError(error instanceof Error ? error.message : 'Search failed');
      } finally {
        setSearchLoading(false);
      }
    }, 250);

    return () => window.clearTimeout(timeout);
  }, [activeRealmId, currentFolderId, searchQuery]);

  useEffect(() => {
    if (activeTab !== 'council') return undefined;
    const interval = window.setInterval(() => {
      void refreshProposals();
    }, 30000);
    return () => window.clearInterval(interval);
  }, [activeTab, refreshProposals]);

  const cooldownProgress = useMemo(() => {
    if (vault.pending_withdrawals.length === 0) return 0;
    const withdrawal = vault.pending_withdrawals[0];
    const start = new Date(withdrawal.requested_at).getTime();
    const end = new Date(withdrawal.available_at).getTime();
    const now = Date.now();
    return Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100));
  }, [vault.pending_withdrawals]);

  const cooldownRemaining = useMemo(() => {
    if (vault.pending_withdrawals.length === 0) return null;
    const withdrawal = vault.pending_withdrawals[0];
    const remaining = new Date(withdrawal.available_at).getTime() - Date.now();
    if (remaining <= 0) return 'Available now';
    const hours = Math.floor(remaining / (1000 * 60 * 60));
    const mins = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));
    const secs = Math.floor((remaining % (1000 * 60)) / 1000);
    return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }, [vault.pending_withdrawals]);

  const runway = Math.round(vault.credits_balance / vault.burn_rate);
  const formatCountdown = (timestamp: number) => {
    const remaining = timestamp - Date.now();
    if (remaining <= 0) return 'Closed';
    const hours = Math.floor(remaining / (1000 * 60 * 60));
    const mins = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours}h ${mins}m`;
  };

  const renderLedgerContent = () => {
    switch (activeLedgerTab) {
      case 'collateral':
        return (
          <>
            <CardsGrid>
              <Card>
                <CardTitle>Collateral Deposited</CardTitle>
                <CardValue>
                  ◈ {vault.collateral_deposited.toLocaleString()}
                </CardValue>
                <CardSubtext>
                  LOCKED: ◈ {vault.collateral_locked.toLocaleString()} ·
                  AVAILABLE: ◈ {vault.collateral_available.toLocaleString()}
                </CardSubtext>
                <ButtonsRow>
                  <PrimaryButton>DEPOSIT</PrimaryButton>
                  <SecondaryButton>WITHDRAW</SecondaryButton>
                </ButtonsRow>
              </Card>

              <Card>
                <CardTitle>Credits Balance</CardTitle>
                <CardValue>
                  ⬡ {vault.credits_balance.toLocaleString()}
                </CardValue>
                <CardSubtext>
                  BURN RATE: {vault.burn_rate}/day · RUNWAY: ~{runway} days
                </CardSubtext>
                <ButtonsRow>
                  <PrimaryButton>PURCHASE CREDITS</PrimaryButton>
                </ButtonsRow>
              </Card>
            </CardsGrid>

            {vault.pending_withdrawals.length > 0 && (
              <CooldownSection>
                <SectionTitle>Cooldown Status</SectionTitle>
                <CooldownCard>
                  <CooldownInfo>
                    <CooldownLabel>
                      WITHDRAW REQUEST: ◈ {vault.pending_withdrawals[0].amount}
                    </CooldownLabel>
                    <CooldownTime>Available in {cooldownRemaining}</CooldownTime>
                  </CooldownInfo>
                  <ProgressBarContainer>
                    <ProgressBlocks value={cooldownProgress} segments={30} />
                    <ProgressPercent>{Math.round(cooldownProgress)}% complete</ProgressPercent>
                  </ProgressBarContainer>
                </CooldownCard>
              </CooldownSection>
            )}
          </>
        );

      case 'staking':
        return (
          <UpgradeCard>
            <UpgradeHeader>
              <UpgradeTitle>Upgrade Trust Tier</UpgradeTitle>
              <TierRow>
                Current: <TrustBadge tier={vault.trust_tier} size="sm" />
                → Next: <TrustBadge tier="gold" size="sm" />
              </TierRow>
            </UpgradeHeader>

            <RequirementsList>
              {stubTierUpgradeRequirements.map((req, i) => (
                <RequirementItem key={i} $met={req.met}>
                  <RequirementCheck $met={req.met}>
                    {req.met ? '✓' : '○'}
                  </RequirementCheck>
                  <RequirementLabel>{req.label}</RequirementLabel>
                  <RequirementProgress>
                    {req.current}/{req.required}
                  </RequirementProgress>
                </RequirementItem>
              ))}
            </RequirementsList>

            <UpgradeButton disabled>UPGRADE TIER (stub)</UpgradeButton>
          </UpgradeCard>
        );

      case 'limits':
        return (
          <>
            <LimitsGrid>
              <LimitCard>
                <LimitHeader>
                  <LimitLabel>Risk Budget</LimitLabel>
                  <LimitValue>
                    ◈ {vault.current_exposure.toLocaleString()} / {vault.max_exposure.toLocaleString()}
                  </LimitValue>
                </LimitHeader>
                <ProgressBlocks
                  value={(vault.current_exposure / vault.max_exposure) * 100}
                  segments={10}
                />
              </LimitCard>

              <LimitCard>
                <LimitHeader>
                  <LimitLabel>Concurrency Caps</LimitLabel>
                  <LimitValue>
                    {vault.active_jobs} / {vault.max_parallel_jobs} slots
                  </LimitValue>
                </LimitHeader>
                <ProgressBlocks
                  value={(vault.active_jobs / vault.max_parallel_jobs) * 100}
                  segments={vault.max_parallel_jobs}
                />
              </LimitCard>

              <SlashingCard>
                <CardTitle>Slashing Exposure (read-only)</CardTitle>
                <SlashingRow>
                  <SlashingItem>
                    <SlashingLabel>At Risk</SlashingLabel>
                    <SlashingValue>
                      ◈ {vault.slashing_at_risk} ({((vault.slashing_at_risk / vault.collateral_deposited) * 100).toFixed(1)}% of collateral)
                    </SlashingValue>
                  </SlashingItem>
                  <SlashingItem>
                    <SlashingLabel>Policy Violations</SlashingLabel>
                    <SlashingValue>{vault.policy_violations}</SlashingValue>
                  </SlashingItem>
                  <SlashingItem>
                    <SlashingLabel>Disputes Pending</SlashingLabel>
                    <SlashingValue $warning={vault.disputes_pending > 0}>
                      {vault.disputes_pending}
                    </SlashingValue>
                  </SlashingItem>
                </SlashingRow>
              </SlashingCard>
            </LimitsGrid>
          </>
        );

      default:
        return null;
    }
  };

  const renderManifestContent = () => {
    if (!activeRealm) {
      return (
        <Panel>
          <PanelTitle>{TENANT_PLURAL}</PanelTitle>
          <RealmMeta>No realms detected</RealmMeta>
        </Panel>
      );
    }

    const shortSteward = `${activeRealm.steward.slice(0, 6)}...${activeRealm.steward.slice(-4)}`;
    const storagePercent = Math.min(
      100,
      (activeRealm.storageUsed / activeRealm.storageTotal) * 100
    );
    const entries = activeRealm.entries;
    const entryMap = new Map(entries.map((entry) => [entry.id, entry]));
    const childrenMap = new Map<string | null, ManifestEntry[]>();

    for (const entry of entries) {
      const parentId = entry.parentId ?? null;
      const list = childrenMap.get(parentId) ?? [];
      list.push(entry);
      childrenMap.set(parentId, list);
    }

    const sortEntries = (list: ManifestEntry[]) =>
      [...list].sort((a, b) => {
        if (a.kind === 'folder' && b.kind !== 'folder') return -1;
        if (a.kind !== 'folder' && b.kind === 'folder') return 1;
        return a.name.localeCompare(b.name);
      });

    const normalizedSearch = searchQuery.trim().toLowerCase();
    const localEntries = normalizedSearch
      ? sortEntries(
          entries.filter(
            (entry) =>
              entry.name.toLowerCase().includes(normalizedSearch) ||
              entry.path.toLowerCase().includes(normalizedSearch)
          )
        )
      : sortEntries(childrenMap.get(currentFolderId ?? null) ?? []);
    const isRemoteSearch = normalizedSearch.length >= 2;
    const visibleEntries = isRemoteSearch
      ? sortEntries(searchResults ?? [])
      : localEntries;

    const breadcrumbs: ManifestEntry[] = [];
    let cursorId = currentFolderId;
    while (cursorId) {
      const entry = entryMap.get(cursorId);
      if (!entry) break;
      breadcrumbs.unshift(entry);
      cursorId = entry.parentId ?? null;
    }

    const selectedEntry = selectedEntryId ? entryMap.get(selectedEntryId) : null;
    const selectedVersions = selectedEntry?.versionGroupId
      ? sortEntries(
          entries.filter((entry) => entry.versionGroupId === selectedEntry.versionGroupId)
        ).sort((a, b) => b.version - a.version)
      : [];
    const latestVersionId = selectedVersions[0]?.id ?? null;

    const realmMembers = members.filter((member) => member.realmId === activeRealm.id);
    const realmInvites = invites.filter((invite) => invite.realmId === activeRealm.id);
    const pendingInvites = realmInvites.filter((invite) => invite.status === 'pending');
    const realmAudit = auditLog.filter((entry) => entry.realmId === activeRealm.id);
    const memberRole = realmMembers.find(
      (member) => member.userId === voterId
    )?.role;
    const manifestEmptyLabel = searchLoading
      ? 'Searching...'
      : searchError
      ? 'Search failed'
      : normalizedSearch.length >= 2
      ? 'No matches found'
      : 'No entries found';

    const hashFile = async (file: File): Promise<string | null> => {
      if (!globalThis.crypto?.subtle) return null;
      const buffer = await file.arrayBuffer();
      const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', buffer);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
    };

    const handleCreateFolder = () => {
      const name = `New Folder ${Date.now().toString(36)}`;
      void createEntry(activeRealm.id, { name, kind: 'folder', parentId: currentFolderId });
    };

    const handleUploadClick = (versionGroupId?: string | null) => {
      setUploadVersionGroupId(versionGroupId ?? null);
      fileInputRef.current?.click();
    };

    const handleUploadFiles = async (files: FileList | null) => {
      if (!files || !files.length) return;
      for (const file of Array.from(files)) {
        const session = await createUploadSession(activeRealm.id, {
          filename: file.name,
          contentType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          parentId: currentFolderId,
          versionGroupId: uploadVersionGroupId ?? undefined,
        });
        if (session?.uploadUrl) {
          await fetch(session.uploadUrl, {
            method: 'PUT',
            body: file,
            headers: { 'Content-Type': file.type || 'application/octet-stream' },
          });
        }
        if (session?.entry) {
          const checksum = await hashFile(file);
          if (checksum) {
            void updateEntry(activeRealm.id, session.entry.id, { checksum });
          }
        }
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
      setUploadVersionGroupId(null);
    };

    const handleDownloadEntry = async (entry: ManifestEntry) => {
      if (!entry.storagePath) {
        setDownloadError('No storage path available.');
        return;
      }
      setDownloadError(null);
      try {
        const result = await vaultApi.getDownloadUrl(activeRealm.id, entry.id);
        if (result.url) {
          window.open(result.url, '_blank', 'noopener,noreferrer');
        } else {
          setDownloadError('Download unavailable.');
        }
      } catch (error) {
        setDownloadError(error instanceof Error ? error.message : 'Download failed.');
      }
    };

    const handleRename = () => {
      if (!selectedEntry || !renameDraft.trim()) return;
      void updateEntry(activeRealm.id, selectedEntry.id, { name: renameDraft.trim() });
      setRenameDraft('');
    };

    const handleMove = () => {
      if (!selectedEntry || moveTargetId === null) return;
      const parentId = moveTargetId === 'root' ? null : moveTargetId;
      void updateEntry(activeRealm.id, selectedEntry.id, { parentId });
      setMoveTargetId(null);
    };

    const handleDelete = () => {
      if (!selectedEntry) return;
      void deleteEntry(activeRealm.id, selectedEntry.id);
      setSelectedEntryId(null);
    };

    const handleEntryDragStart = (event: DragEvent<HTMLDivElement>, entryId: string) => {
      event.dataTransfer.setData('text/plain', entryId);
    };

    const handleFolderDrop = (event: DragEvent<HTMLElement>, folderId: string | null) => {
      event.preventDefault();
      const entryId = event.dataTransfer.getData('text/plain');
      if (!entryId || entryId === folderId) return;
      void updateEntry(activeRealm.id, entryId, { parentId: folderId });
    };

    return (
      <ManifestLayout>
        <Panel>
          <PanelTitle>{TENANT_PLURAL}</PanelTitle>
          <RealmList>
            {realms.map((realm) => (
              <RealmButton
                key={realm.id}
                $active={realm.id === activeRealm.id}
                onClick={() => setActiveRealmId(realm.id)}
              >
                <RealmHeader>
                  <RealmStatusDot $status={realm.status} />
                  <RealmName>{realm.name}</RealmName>
                  {realm.id === activeRealm.id && memberRole && <RoleBadge $role={memberRole}>{memberRole}</RoleBadge>}
                </RealmHeader>
                <RealmMeta>STATUS: {realm.status.toUpperCase()}</RealmMeta>
                <RealmMeta>
                  STEWARD: {realm.steward.slice(0, 6)}...{realm.steward.slice(-4)}
                </RealmMeta>
              </RealmButton>
            ))}
          </RealmList>
          <PanelTitle>Folders</PanelTitle>
          <TreeList>
            <TreeItem
              $active={!currentFolderId}
              onClick={() => setCurrentFolderId(null)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => handleFolderDrop(event, null)}
            >
              <FolderGlyph size={14} />
              Root
            </TreeItem>
            {sortEntries(entries.filter((entry) => entry.kind === 'folder' && !entry.parentId)).map((folder) => {
              const renderBranch = (node: ManifestEntry, depth = 0): ReactElement[] => {
                const children = sortEntries(
                  entries.filter((entry) => entry.kind === 'folder' && entry.parentId === node.id)
                );
                const nodes = [
                  (
                    <TreeItem
                      key={node.id}
                      $depth={depth + 1}
                      $active={currentFolderId === node.id}
                      onClick={() => setCurrentFolderId(node.id)}
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => handleFolderDrop(event, node.id)}
                    >
                      <FolderGlyph size={12} />
                      {node.name}
                    </TreeItem>
                  ),
                ];
                for (const child of children) {
                  nodes.push(...renderBranch(child, depth + 1));
                }
                return nodes;
              };
              return renderBranch(folder, 0);
            })}
          </TreeList>
        </Panel>

        <ManifestPanel>
          <ManifestHeaderRow>
            <ManifestTitle>
              <ManifestName>{TENANT_LABEL} Manifest</ManifestName>
              <ManifestSubline>
                {activeRealm.name} · {activeRealm.vaultId} · {shortSteward}
              </ManifestSubline>
            </ManifestTitle>
          </ManifestHeaderRow>

          <Breadcrumbs>
            <BreadcrumbButton
              $active={!currentFolderId}
              onClick={() => setCurrentFolderId(null)}
            >
              Root
            </BreadcrumbButton>
            {breadcrumbs.map((crumb, index) => (
              <BreadcrumbButton
                key={crumb.id}
                $active={index === breadcrumbs.length - 1}
                onClick={() => setCurrentFolderId(crumb.id)}
              >
                {crumb.name}
              </BreadcrumbButton>
            ))}
          </Breadcrumbs>

          <ManifestToolbar>
            <SearchInput
              placeholder="Search entries"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
            {searchLoading && <SearchStatus>Searching...</SearchStatus>}
            {!searchLoading && searchError && <SearchStatus $error>{searchError}</SearchStatus>}
            {!searchLoading && !searchError && normalizedSearch.length >= 2 && (
              <SearchStatus>{visibleEntries.length} results</SearchStatus>
            )}
            <ManifestActions>
              <ActionButton onClick={handleCreateFolder}>New Folder</ActionButton>
              <ActionButton onClick={() => handleUploadClick(null)}>Upload</ActionButton>
              <ActionButton
                disabled={!selectedEntry}
                onClick={() => selectedEntry && setRenameDraft(selectedEntry.name)}
              >
                Rename
              </ActionButton>
              <ActionButton
                disabled={!selectedEntry}
                onClick={() => selectedEntry && setMoveTargetId(selectedEntry.parentId ?? 'root')}
              >
                Move
              </ActionButton>
              <ActionButton disabled={!selectedEntry} onClick={handleDelete}>Delete</ActionButton>
            </ManifestActions>
          </ManifestToolbar>

          {renameDraft && selectedEntry && (
            <InlineRow>
              <SearchInput
                value={renameDraft}
                onChange={(event) => setRenameDraft(event.target.value)}
              />
              <ActionButton onClick={handleRename}>Confirm</ActionButton>
              <ActionButton onClick={() => setRenameDraft('')}>Cancel</ActionButton>
            </InlineRow>
          )}

          {moveTargetId !== null && selectedEntry && (
            <InlineRow>
              <InlineSelect
                value={moveTargetId ?? 'root'}
                onChange={(event) => setMoveTargetId(event.target.value)}
              >
                <option value="root">Root</option>
                {entries
                  .filter((entry) => entry.kind === 'folder' && entry.id !== selectedEntry.id)
                  .map((folder) => (
                    <option key={folder.id} value={folder.id}>
                      {folder.name}
                    </option>
                  ))}
              </InlineSelect>
              <ActionButton onClick={handleMove}>Relocate</ActionButton>
              <ActionButton onClick={() => setMoveTargetId(null)}>Cancel</ActionButton>
            </InlineRow>
          )}

          <input
            ref={fileInputRef}
            type="file"
            style={{ display: 'none' }}
            multiple
            onChange={(event) => void handleUploadFiles(event.target.files)}
          />

          <ManifestTableHeader>
            <ManifestRow $header>
              <span>Name</span>
              <span>Kind</span>
              <span>Size</span>
              <span>Updated</span>
              <span>Access</span>
            </ManifestRow>
          </ManifestTableHeader>
          <ManifestRows
            entries={visibleEntries}
            selectedEntryId={selectedEntryId}
            emptyLabel={manifestEmptyLabel}
            onSelect={setSelectedEntryId}
            onOpenFolder={setCurrentFolderId}
            onDragStart={handleEntryDragStart}
            onFolderDrop={handleFolderDrop}
          />
        </ManifestPanel>

        <Panel>
          <PanelTitle>Vault Index</PanelTitle>
          <RealmStats>
            <StatRow>
              <StatLabel>Vault ID</StatLabel>
              <StatValue>{activeRealm.vaultId}</StatValue>
            </StatRow>
            <StatRow>
              <StatLabel>Steward</StatLabel>
              <StatValue>{shortSteward}</StatValue>
            </StatRow>
            <StatRow>
              <StatLabel>Storage</StatLabel>
              <LabeledProgressBlocks value={storagePercent} segments={12} />
              <StatValue>
                {activeRealm.storageUsed} / {activeRealm.storageTotal} MB
              </StatValue>
            </StatRow>
            <StatRow>
              <StatLabel>Sigils</StatLabel>
              <SigilList>
                {activeRealm.sigils.map((sigil) => (
                  <SigilPill key={sigil}>{sigil}</SigilPill>
                ))}
              </SigilList>
            </StatRow>
          </RealmStats>
          {selectedEntry && (
            <>
              <SectionTitle>Selected Entry</SectionTitle>
              <EntryDetails>
                <div>PATH: {selectedEntry.path}</div>
                <div>KIND: {selectedEntry.kind.toUpperCase()}</div>
                <div>VERSION: v{selectedEntry.version}</div>
                {selectedEntry.storagePath && <div>STORAGE: {selectedEntry.storagePath}</div>}
              </EntryDetails>
              {selectedEntry.kind === 'file' && (
                <ButtonsRow>
                  <SecondaryButton
                    onClick={() => void handleDownloadEntry(selectedEntry)}
                    disabled={!selectedEntry.storagePath}
                  >
                    Download
                  </SecondaryButton>
                  <SecondaryButton onClick={() => handleUploadClick(selectedEntry.versionGroupId ?? null)}>
                    Upload Version
                  </SecondaryButton>
                </ButtonsRow>
              )}
              {downloadError && <EntryNotice $error>{downloadError}</EntryNotice>}
              {selectedVersions.length > 1 && (
                <>
                  <SectionTitle>Versions</SectionTitle>
                  <VersionList>
                    {selectedVersions.map((version) => (
                      <VersionRow key={version.id}>
                        <VersionMeta>
                          <span>v{version.version}</span>
                          {latestVersionId === version.id && <VersionTag>Current</VersionTag>}
                          {version.sealed && <VersionTag>Sealed</VersionTag>}
                          <span>{version.updatedAt}</span>
                        </VersionMeta>
                        <VersionActions>
                          {version.storagePath && (
                            <VersionButton onClick={() => void handleDownloadEntry(version)}>
                              Download
                            </VersionButton>
                          )}
                        </VersionActions>
                      </VersionRow>
                    ))}
                  </VersionList>
                </>
              )}
            </>
          )}
          <SectionTitle>Members</SectionTitle>
          <MemberList>
            {realmMembers.map((member) => (
              <MemberRow key={member.userId}>
                <span>{member.userId.slice(0, 6)}...{member.userId.slice(-4)}</span>
                <RoleBadge $role={member.role}>{member.role}</RoleBadge>
              </MemberRow>
            ))}
          </MemberList>
          <InviteForm>
            <InviteInput
              placeholder="Invitee wallet/email"
              value={invitee}
              onChange={(event) => setInvitee(event.target.value)}
            />
            <InviteSelect
              value={inviteRole}
              onChange={(event) => setInviteRole(event.target.value as VaultRole)}
            >
              <option value="viewer">Viewer</option>
              <option value="council">Council</option>
              <option value="steward">Steward</option>
              <option value="owner">Owner</option>
            </InviteSelect>
            <ActionButton
              onClick={() => {
                if (!invitee.trim()) return;
                void inviteMember(activeRealm.id, invitee.trim(), inviteRole);
                setInvitee('');
              }}
            >
              Send Invite
            </ActionButton>
            {pendingInvites.map((invite) => (
              <MemberRow key={invite.id}>
                <span>{invite.invitee}</span>
                <ActionButton onClick={() => void acceptInvite(invite.id)}>Accept</ActionButton>
              </MemberRow>
            ))}
          </InviteForm>
          <SectionTitle>Audit</SectionTitle>
          <AuditList>
            {realmAudit.map((entry) => (
              <AuditRow key={entry.id}>
                <div>{entry.action}</div>
                <div>{new Date(entry.createdAt).toLocaleString()}</div>
              </AuditRow>
            ))}
          </AuditList>
        </Panel>
      </ManifestLayout>
    );
  };

  const renderCouncilContent = () => {
    const canPropose = isAuthenticated && Boolean(user?.walletAddress);
    const quorumValue = Number.isFinite(proposalQuorum) ? Math.max(1, proposalQuorum) : 1;
    const targetValid = (() => {
      if (proposalType === 'seal_entry' || proposalType === 'unseal_entry') {
        return Boolean(proposalTargetEntryId);
      }
      if (proposalType === 'grant_role' || proposalType === 'revoke_role') {
        return Boolean(proposalTargetUserId);
      }
      return true;
    })();

    const handleCreateProposal = () => {
      if (!proposalTitle.trim() || !proposalRealmId) return;
      void createProposal({
        title: proposalTitle.trim(),
        realmId: proposalRealmId,
        quorum: quorumValue,
        proposalType,
        targetEntryId: proposalType === 'seal_entry' || proposalType === 'unseal_entry'
          ? proposalTargetEntryId || null
          : null,
        targetUserId: proposalType === 'grant_role' || proposalType === 'revoke_role'
          ? proposalTargetUserId || null
          : null,
        targetRole: proposalType === 'grant_role' || proposalType === 'revoke_role'
          ? proposalTargetRole
          : null,
      });
      setProposalTitle('');
    };

    const handleLoadVotes = async (proposalId: string) => {
      setVotesLoadingId(proposalId);
      try {
        const votes = await vaultApi.listProposalVotes(proposalId, 200);
        setProposalVoteHistory((state) => ({ ...state, [proposalId]: votes }));
      } catch {
        setProposalVoteHistory((state) => ({ ...state, [proposalId]: [] }));
      } finally {
        setVotesLoadingId(null);
      }
    };

    const handleExecuteProposal = async (proposalId: string) => {
      setExecuteLoadingId(proposalId);
      try {
        const proposal = await vaultApi.executeProposal(proposalId);
        if (proposal) {
          upsertProposal(proposal);
        } else {
          await refreshProposals();
        }
      } finally {
        setExecuteLoadingId(null);
      }
    };

    const selectedRealm = realms.find((realm) => realm.id === proposalRealmId) ?? activeRealm;
    const entryOptions = selectedRealm?.entries ?? [];
    const proposalPreview = (() => {
      if (proposalType === 'seal_entry') {
        const entry = entryOptions.find((item) => item.id === proposalTargetEntryId);
        return entry ? `Seal entry: ${entry.name}` : 'Select entry to seal.';
      }
      if (proposalType === 'unseal_entry') {
        const entry = entryOptions.find((item) => item.id === proposalTargetEntryId);
        return entry ? `Unseal entry: ${entry.name}` : 'Select entry to unseal.';
      }
      if (proposalType === 'grant_role') {
        return proposalTargetUserId
          ? `Grant ${proposalTargetRole} role to ${proposalTargetUserId.slice(0, 6)}...`
          : 'Select user to grant role.';
      }
      return proposalTargetUserId
        ? `Revoke access from ${proposalTargetUserId.slice(0, 6)}...`
        : 'Select user to revoke.';
    })();

    return (
      <>
        <CouncilPanel>
          <PanelTitle>Council Docket</PanelTitle>
          <CouncilForm>
            <FormRow>
              <FormField>
                <FieldLabel>Proposal</FieldLabel>
                <FieldInput
                  value={proposalTitle}
                  onChange={(event) => setProposalTitle(event.target.value)}
                  placeholder={`Draft ${TENANT_LABEL} order`}
                />
              </FormField>
              <FormField>
                <FieldLabel>Type</FieldLabel>
                <FieldSelect
                  value={proposalType}
                  onChange={(event) => setProposalType(event.target.value as VaultProposalType)}
                >
                  <option value="seal_entry">Seal Entry</option>
                  <option value="unseal_entry">Unseal Entry</option>
                  <option value="grant_role">Grant Role</option>
                  <option value="revoke_role">Revoke Role</option>
                </FieldSelect>
              </FormField>
              <FormField>
                <FieldLabel>{TENANT_LABEL}</FieldLabel>
                <FieldSelect
                  value={proposalRealmId}
                  onChange={(event) => setProposalRealmId(event.target.value)}
                >
                  {realms.map((realm) => (
                    <option key={realm.id} value={realm.id}>
                      {realm.name}
                    </option>
                  ))}
                </FieldSelect>
              </FormField>
              <FormField>
                <FieldLabel>Quorum</FieldLabel>
                <FieldInput
                  type="number"
                  min={1}
                  value={proposalQuorum}
                  onChange={(event) => setProposalQuorum(Number(event.target.value))}
                />
              </FormField>
            </FormRow>
            {(proposalType === 'seal_entry' || proposalType === 'unseal_entry') && (
              <FormRow>
                <FormField>
                  <FieldLabel>Entry</FieldLabel>
                  <FieldSelect
                    value={proposalTargetEntryId}
                    onChange={(event) => setProposalTargetEntryId(event.target.value)}
                  >
                    <option value="">Select entry</option>
                    {entryOptions.map((entry) => (
                      <option key={entry.id} value={entry.id}>
                        {entry.name}
                      </option>
                    ))}
                  </FieldSelect>
                </FormField>
              </FormRow>
            )}
            {(proposalType === 'grant_role' || proposalType === 'revoke_role') && (
              <FormRow>
                <FormField>
                  <FieldLabel>Member</FieldLabel>
                  <FieldSelect
                    value={proposalTargetUserId}
                    onChange={(event) => setProposalTargetUserId(event.target.value)}
                  >
                    <option value="">Select member</option>
                    {members
                      .filter((member) => member.realmId === proposalRealmId)
                      .map((member) => (
                        <option key={member.userId} value={member.userId}>
                          {member.userId}
                        </option>
                      ))}
                  </FieldSelect>
                </FormField>
                <FormField>
                  <FieldLabel>Role</FieldLabel>
                  <FieldSelect
                    value={proposalTargetRole}
                    onChange={(event) => setProposalTargetRole(event.target.value as VaultRole)}
                  >
                    <option value="viewer">Viewer</option>
                    <option value="council">Council</option>
                    <option value="steward">Steward</option>
                    <option value="owner">Owner</option>
                  </FieldSelect>
                </FormField>
              </FormRow>
            )}
            <FormActions>
              <PrimaryButton
                disabled={!canPropose || !proposalTitle.trim() || !targetValid}
                onClick={handleCreateProposal}
              >
                Create Proposal
              </PrimaryButton>
              <FormNote>{proposalPreview}</FormNote>
              {!canPropose && <FormNote>Connect wallet to propose.</FormNote>}
            </FormActions>
          </CouncilForm>
        </CouncilPanel>

        <CouncilGrid>
          {proposals.map((proposal) => {
            const realm = realms.find((item) => item.id === proposal.realmId);
            const totalVotes = proposal.votesFor + proposal.votesAgainst;
            const quorumProgress = proposal.quorum > 0
              ? Math.min(100, (totalVotes / proposal.quorum) * 100)
              : 0;
            const proposalVoteRegistry = voteRegistry[proposal.id] ?? {};
            const voteRecord = voterId ? proposalVoteRegistry[voterId] : undefined;
            const hasVoted = Boolean(voteRecord);
            const isExpired = proposal.status === 'open' && proposal.closesAt <= Date.now();
            const status = isExpired ? 'expired' : proposal.status;
            const canVote =
              status === 'open' &&
              Boolean(user?.walletAddress) &&
              !hasVoted;
            const canExecute = status === 'passed' && !proposal.executedAt;
            const history = proposalVoteHistory[proposal.id];
            const targetEntry = proposal.targetEntryId
              ? realm?.entries.find((entry) => entry.id === proposal.targetEntryId)
              : null;
            const executionLabel = proposal.executedAt
              ? proposal.executionError
                ? `EXEC ERROR: ${proposal.executionError}`
                : 'EXECUTED'
              : 'PENDING EXEC';

            return (
              <CouncilCard key={proposal.id}>
                <CouncilHeader>
                  <CouncilTitle>{proposal.title}</CouncilTitle>
                  <CouncilMeta>
                    <span>{realm?.name ?? `Unknown ${TENANT_LABEL}`}</span>
                    <CouncilStatus $status={status}>
                      {status.toUpperCase()}
                    </CouncilStatus>
                  </CouncilMeta>
                </CouncilHeader>
                <CouncilLine>
                  ACTION: {proposal.proposalType.replace('_', ' ').toUpperCase()}
                </CouncilLine>
                {proposal.targetEntryId && (
                  <CouncilLine>TARGET: {targetEntry?.name ?? proposal.targetEntryId}</CouncilLine>
                )}
                {proposal.targetUserId && (
                  <CouncilLine>USER: {proposal.targetUserId}</CouncilLine>
                )}
                <LabeledProgressBlocks value={quorumProgress} segments={12} />
                <CouncilLine>
                  FOR {proposal.votesFor} / AGAINST {proposal.votesAgainst} / QUORUM {proposal.quorum}
                </CouncilLine>
                <CouncilLine>CLOSES: {formatCountdown(proposal.closesAt)}</CouncilLine>
                {status === 'passed' && <CouncilLine>{executionLabel}</CouncilLine>}
                <CouncilActions>
                  <VoteRow>
                    <VoteButton
                      $intent="for"
                      disabled={!canVote}
                      onClick={() =>
                        void castVote({
                          proposalId: proposal.id,
                          voterId,
                          direction: 'for',
                        })
                      }
                    >
                      Affirm
                    </VoteButton>
                    <VoteButton
                      $intent="against"
                      disabled={!canVote}
                      onClick={() =>
                        void castVote({
                          proposalId: proposal.id,
                          voterId,
                          direction: 'against',
                        })
                      }
                    >
                      Deny
                    </VoteButton>
                  </VoteRow>
                  <ActionButton
                    disabled={votesLoadingId === proposal.id}
                    onClick={() => void handleLoadVotes(proposal.id)}
                  >
                    {votesLoadingId === proposal.id ? 'Loading' : 'Votes'}
                  </ActionButton>
                  <ActionButton
                    disabled={!canExecute || executeLoadingId === proposal.id}
                    onClick={() => void handleExecuteProposal(proposal.id)}
                  >
                    {executeLoadingId === proposal.id ? 'Executing' : 'Execute'}
                  </ActionButton>
                </CouncilActions>
                <CouncilLine>
                  {voteRecord
                    ? `Voted ${voteRecord.toUpperCase()}`
                    : !user?.walletAddress
                    ? 'Connect wallet to vote.'
                    : status === 'open'
                    ? 'Votes open.'
                    : 'Voting closed.'}
                </CouncilLine>
                {proposal.recentVotes && proposal.recentVotes.length > 0 && (
                  <CouncilLine>
                    Recent: {proposal.recentVotes.map((vote) => vote.direction.toUpperCase()).join(' · ')}
                  </CouncilLine>
                )}
                {history && history.length > 0 && (
                  <VoteHistory>
                    {history.slice(0, 12).map((vote) => (
                      <VoteHistoryRow key={`${proposal.id}-${vote.voterId}`}>
                        <span>{vote.voterId.slice(0, 6)}...{vote.voterId.slice(-4)}</span>
                        <span>{vote.direction.toUpperCase()}</span>
                      </VoteHistoryRow>
                    ))}
                  </VoteHistory>
                )}
              </CouncilCard>
            );
          })}
        </CouncilGrid>
      </>
    );
  };

  return (
    <Container>
      <Header>
        <HeaderTop>
          <TitleRow>
            <Icon>
              <VaultGlyph size={22} />
            </Icon>
            <Title>Vault</Title>
          </TitleRow>
          <TrustBadge tier={vault.trust_tier} />
        </HeaderTop>
      </Header>

      <TabBar>
        <Tab $active={activeTab === 'manifest'} onClick={() => setActiveTab('manifest')}>
          <VaultGlyph size={14} />
          Manifest
        </Tab>
        <Tab $active={activeTab === 'ledger'} onClick={() => setActiveTab('ledger')}>
          <LedgerGlyph size={14} />
          Ledger
        </Tab>
        <Tab $active={activeTab === 'council'} onClick={() => setActiveTab('council')}>
          <CouncilGlyph size={14} />
          Council
        </Tab>
      </TabBar>

      <ContentArea>
        {activeTab === 'manifest' && renderManifestContent()}
        {activeTab === 'ledger' && (
          <>
            <SubTabBar>
              <SubTab
                $active={activeLedgerTab === 'collateral'}
                onClick={() => setActiveLedgerTab('collateral')}
              >
                Collateral
              </SubTab>
              <SubTab
                $active={activeLedgerTab === 'staking'}
                onClick={() => setActiveLedgerTab('staking')}
              >
                Staking
              </SubTab>
              <SubTab
                $active={activeLedgerTab === 'limits'}
                onClick={() => setActiveLedgerTab('limits')}
              >
                Limits
              </SubTab>
            </SubTabBar>
            {renderLedgerContent()}
          </>
        )}
        {activeTab === 'council' && renderCouncilContent()}
      </ContentArea>

      <Footer>
        <FooterItem>VAULT v0.2.0</FooterItem>
        <FooterItem>MODE: {activeTab.toUpperCase()}</FooterItem>
        <FooterItem>INSTANCE: VLT-{id.slice(0, 4).toUpperCase()}</FooterItem>
      </Footer>
    </Container>
  );
}
