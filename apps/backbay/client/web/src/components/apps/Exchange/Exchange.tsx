'use client';

import { useState, useEffect, useCallback } from 'react';
import styled, { keyframes } from 'styled-components';
import { motion, AnimatePresence } from 'motion/react';
import { navigateToDeepLink, deepLinks } from '@/lib/deepLink';
import { listingsApi } from '@/lib/api/listings';
import type { MarketplaceListing } from '@/types/listings';

// ============================================================================
// Animations
// ============================================================================

const shimmer = keyframes`
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
`;

const pulse = keyframes`
  0%, 100% { opacity: 0.6; }
  50% { opacity: 1; }
`;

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
  margin-bottom: 8px;
`;

const TitleRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const Icon = styled.span`
  font-size: 24px;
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

const TrustBadge = styled.span<{ $tier: string }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  padding: 4px 10px;
  border-radius: 2px;
  text-transform: uppercase;
  letter-spacing: 0.08em;

  ${({ $tier, theme }) => {
    switch ($tier) {
      case 'gold':
        return `
          background: ${theme.colors.goldGlow};
          border: 1px solid ${theme.colors.goldDim};
          color: ${theme.colors.gold};
        `;
      case 'silver':
        return `
          background: ${theme.colors.steelGlow};
          border: 1px solid ${theme.colors.steel}40;
          color: ${theme.colors.steelBright};
        `;
      default:
        return `
          background: ${theme.colors.bgRaised};
          border: 1px solid ${theme.colors.borderMid};
          color: ${theme.colors.textDim};
        `;
    }
  }}
`;

const SubtitleRow = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
`;

const Subtitle = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  letter-spacing: 0.05em;
`;

const LiveDot = styled.span`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: ${({ theme }) => theme.colors.steel};
  animation: ${pulse} 2s ease-in-out infinite;
`;

// Tab Navigation
const TabBar = styled.div`
  display: flex;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
  padding: 0 16px;
`;

const Tab = styled.button<{ $active: boolean }>`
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
  position: relative;

  &:hover {
    color: ${({ theme }) => theme.colors.textBright};
    background: rgba(212, 168, 75, 0.05);
  }

  ${({ $active, theme }) =>
    $active &&
    `
    &::before {
      content: '';
      position: absolute;
      bottom: -2px;
      left: 0;
      right: 0;
      height: 2px;
      background: ${theme.colors.gold};
      box-shadow: 0 0 8px ${theme.colors.gold}60;
    }
  `}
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
    &:hover {
      background: ${({ theme }) => theme.colors.textMuted};
    }
  }
`;

const SectionHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
`;

const SectionTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0;
`;

const ListingsToolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
  flex-wrap: wrap;
`;

const ListingsSearch = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  min-width: 220px;
`;

const ListingsSearchInput = styled.input`
  flex: 1;
  padding: 8px 10px;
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

const ListingsStatus = styled.span<{ $error?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ $error, theme }) => ($error ? theme.colors.crimson : theme.colors.textMuted)};
`;

const PrimaryButton = styled.button`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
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
    background: ${({ theme }) => theme.colors.gold};
    filter: brightness(1.15);
    box-shadow: 0 0 12px ${({ theme }) => theme.colors.goldGlow};
  }
`;

const SecondaryButton = styled.button`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 11px;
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
    color: ${({ theme }) => theme.colors.gold};
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

// Table Components
const Table = styled.div`
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  overflow: hidden;
`;

const TableHeader = styled.div`
  display: grid;
  grid-template-columns: 1fr 1.5fr 0.8fr 0.8fr 0.8fr;
  gap: 12px;
  padding: 12px 16px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const TableHeaderCell = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const TableRow = styled.div`
  display: grid;
  grid-template-columns: 1fr 1.5fr 0.8fr 0.8fr 0.8fr;
  gap: 12px;
  padding: 14px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  transition: background 0.15s ease;

  &:last-child {
    border-bottom: none;
  }

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const TableCell = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  display: flex;
  align-items: center;
  gap: 8px;
`;

const VerifiedBadge = styled.span`
  font-size: 10px;
  color: ${({ theme }) => theme.colors.steel};
`;

// Empty State
const EmptyState = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 48px 24px;
  text-align: center;
`;

const EmptyIcon = styled.span`
  font-size: 48px;
  color: ${({ theme }) => theme.colors.borderMid};
  margin-bottom: 16px;
`;

const EmptyTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  margin: 0 0 8px 0;
`;

const EmptyText = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0 0 20px 0;
  max-width: 280px;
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

// ============================================================================
// Onboarding Modal
// ============================================================================

const ModalOverlay = styled(motion.div)`
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.85);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
`;

const ModalContent = styled(motion.div)`
  width: 380px;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 2px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  overflow: hidden;
`;

const ModalHeader = styled.div`
  padding: 24px 24px 20px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
`;

const ModalTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xl};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
  margin: 0 0 4px 0;
`;

const ModalSubtitle = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
  margin: 0;
`;

const ModalBody = styled.div`
  padding: 20px 24px;
`;

const StepList = styled.ol`
  list-style: none;
  padding: 0;
  margin: 0;
  counter-reset: step-counter;
`;

const StepItem = styled.li`
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 14px 0;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  counter-increment: step-counter;

  &:last-child {
    border-bottom: none;
  }
`;

const StepNumber = styled.span`
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.gold};
  flex-shrink: 0;

  &::before {
    content: counter(step-counter);
  }
`;

const StepContent = styled.div`
  flex: 1;
`;

const StepTitle = styled.h4`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0 0 4px 0;
`;

const StepDescription = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  margin: 0;
  line-height: 1.5;
`;

const ModalFooter = styled.div`
  padding: 16px 24px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
  display: flex;
  justify-content: flex-end;
`;

// ============================================================================
// Vault Section Components
// ============================================================================

const VaultGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
  margin-bottom: 24px;
`;

const VaultCard = styled.div`
  padding: 16px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
`;

const VaultLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const VaultValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xl};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.gold};
  margin-top: 8px;
`;

const VaultUnit = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
  margin-left: 4px;
`;

// Venue Card Components
const VenueCard = styled.div`
  padding: 20px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  margin-bottom: 16px;
`;

const VenueCardHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const VenueCardTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0;
`;

const VenueStatsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  margin-bottom: 16px;
`;

const VenueStat = styled.div`
  text-align: center;
`;

const VenueStatLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const VenueStatValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.lg};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.textBright};
  margin-top: 4px;
`;

const VenueInfoRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 0;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const VenueTiers = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

const VenueActions = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 12px;
`;

// ============================================================================
// Component
// ============================================================================

type TabId = 'listings' | 'lease' | 'venue' | 'verification' | 'vault';

interface Tab {
  id: TabId;
  label: string;
}

const tabs: Tab[] = [
  { id: 'listings', label: 'Listings' },
  { id: 'lease', label: 'Lease Desk' },
  { id: 'venue', label: 'Venue' },
  { id: 'verification', label: 'Verification' },
  { id: 'vault', label: 'Vault' },
];

const stubLeases = [
  { id: 'LEA-001', resource: 'GPU Capacity', rate: '12/hr', term: '1-24h', status: 'AVAILABLE' },
  { id: 'LEA-002', resource: 'Verifier Node', rate: '50/day', term: '7-30d', status: 'LEASED' },
  { id: 'LEA-003', resource: 'Fab Agent', rate: '8/hr', term: '1-8h', status: 'AVAILABLE' },
];

const stubVenues = [
  {
    id: 'VEN-001',
    name: 'Citadel Exchange',
    status: 'ACTIVE',
    listings: 142,
    volume24h: 24500,
    feeRate: 2.5,
    allowedTiers: ['Gold', 'Silver'],
  },
];

const stubVerifications = [
  { listingId: 'LST-001', receiptId: 'RCP-8a3f', status: 'VERIFIED', anchored: 'IPFS' },
  { listingId: 'LST-002', receiptId: 'RCP-7b2e', status: 'PENDING', anchored: null },
  { listingId: 'LST-003', receiptId: 'RCP-6c1d', status: 'VERIFIED', anchored: 'ARWEAVE' },
];

const stubVaultSummary = {
  collateral: 5000,
  credits: 2340,
  trustTier: 'SILVER',
  burnRate: 12.4,
  runway: 188,
};

const listingMinorUnits: Record<string, number> = {
  USD: 2,
  EUR: 2,
  GBP: 2,
  SOL: 9,
};

const formatListingLabel = (value: string) => value.replace(/_/g, ' ').toUpperCase();

const formatListingPrice = (amount: number, currency: string) => {
  const decimals = listingMinorUnits[currency] ?? 0;
  const normalized = amount / Math.pow(10, decimals);
  if (currency === 'USD' || currency === 'EUR' || currency === 'GBP') {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: decimals,
    }).format(normalized);
  }
  const fractionDigits = Math.min(decimals, 6);
  return `${normalized.toLocaleString('en-US', {
    maximumFractionDigits: fractionDigits,
  })} ${currency}`;
};

interface ExchangeProps {
  id: string;
}

export function Exchange({ id }: ExchangeProps) {
  const [activeTab, setActiveTab] = useState<TabId>('listings');
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [listings, setListings] = useState<MarketplaceListing[]>([]);
  const [listingQuery, setListingQuery] = useState('');
  const [listingsLoading, setListingsLoading] = useState(false);
  const [listingsError, setListingsError] = useState<string | null>(null);

  // Check if first run
  useEffect(() => {
    const hasSeenOnboarding = localStorage.getItem('exchange-onboarding-seen');
    if (!hasSeenOnboarding) {
      setShowOnboarding(true);
    }
  }, []);

  const handleDismissOnboarding = useCallback(() => {
    localStorage.setItem('exchange-onboarding-seen', 'true');
    setShowOnboarding(false);
  }, []);

  useEffect(() => {
    if (activeTab !== 'listings') return;
    const trimmed = listingQuery.trim();
    const query = trimmed.length >= 2 ? trimmed : undefined;
    let cancelled = false;
    setListingsLoading(true);
    setListingsError(null);
    const handle = setTimeout(() => {
      listingsApi
        .list({ status: 'active', query, limit: 50 })
        .then((data) => {
          if (cancelled) return;
          setListings(data);
        })
        .catch((error) => {
          if (cancelled) return;
          setListingsError(error instanceof Error ? error.message : 'Failed to load listings');
        })
        .finally(() => {
          if (cancelled) return;
          setListingsLoading(false);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(handle);
      setListingsLoading(false);
    };
  }, [activeTab, listingQuery]);

  const renderTabContent = () => {
    switch (activeTab) {
      case 'listings': {
        const normalizedQuery = listingQuery.trim();
        const showSearchResults = normalizedQuery.length >= 2;
        const listingEmptyTitle = listingsLoading
          ? 'Loading Listings'
          : listingsError
            ? 'Listings Unavailable'
            : showSearchResults
              ? 'No Matches Found'
              : 'No Active Listings';
        const listingEmptyText = listingsLoading
          ? 'Syncing the latest marketplace inventory.'
          : listingsError
            ? 'We could not fetch marketplace listings. Try again in a moment.'
            : showSearchResults
              ? 'Adjust your search or try a broader query.'
              : 'Publish your first listing or check back for new arrivals.';

        return (
          <>
            <SectionHeader>
              <SectionTitle>Marketplace Listings</SectionTitle>
              <PrimaryButton>+ Create Listing</PrimaryButton>
            </SectionHeader>
            <ListingsToolbar>
              <ListingsSearch>
                <ListingsSearchInput
                  value={listingQuery}
                  onChange={(event) => setListingQuery(event.target.value)}
                  placeholder="Search titles, descriptions"
                />
                {listingsLoading && <ListingsStatus>Loading...</ListingsStatus>}
                {!listingsLoading && listingsError && <ListingsStatus $error>{listingsError}</ListingsStatus>}
                {!listingsLoading && !listingsError && showSearchResults && (
                  <ListingsStatus>{listings.length} matches</ListingsStatus>
                )}
              </ListingsSearch>
            </ListingsToolbar>
            {listings.length === 0 ? (
              <EmptyState>
                <EmptyIcon>+</EmptyIcon>
                <EmptyTitle>{listingEmptyTitle}</EmptyTitle>
                <EmptyText>{listingEmptyText}</EmptyText>
                <PrimaryButton>+ Create Listing</PrimaryButton>
              </EmptyState>
            ) : (
              <Table>
                <TableHeader>
                  <TableHeaderCell>Listing ID</TableHeaderCell>
                  <TableHeaderCell>Title</TableHeaderCell>
                  <TableHeaderCell>Price</TableHeaderCell>
                  <TableHeaderCell>Type</TableHeaderCell>
                  <TableHeaderCell>Status</TableHeaderCell>
                </TableHeader>
                {listings.map((listing) => (
                  <TableRow key={listing.id}>
                    <TableCell style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: '11px' }}>
                      {listing.id}
                    </TableCell>
                    <TableCell>{listing.title}</TableCell>
                    <TableCell>{formatListingPrice(listing.price_amount, listing.price_currency)}</TableCell>
                    <TableCell>
                      <TrustBadge
                        $tier={
                          listing.listing_type === 'asset'
                            ? 'gold'
                            : listing.listing_type === 'service'
                              ? 'silver'
                              : 'bronze'
                        }
                      >
                        {formatListingLabel(listing.listing_type)}
                      </TrustBadge>
                    </TableCell>
                    <TableCell>
                      <VerifiedBadge>{formatListingLabel(listing.status)}</VerifiedBadge>
                    </TableCell>
                  </TableRow>
                ))}
              </Table>
            )}
          </>
        );
      }

      case 'lease':
        return (
          <>
            <SectionHeader>
              <SectionTitle>Your Lease Offers</SectionTitle>
              <PrimaryButton>+ Create Lease Offer</PrimaryButton>
            </SectionHeader>
            <Table>
              <TableHeader>
                <TableHeaderCell>Offer ID</TableHeaderCell>
                <TableHeaderCell>Resource</TableHeaderCell>
                <TableHeaderCell>Rate</TableHeaderCell>
                <TableHeaderCell>Term</TableHeaderCell>
                <TableHeaderCell>Status</TableHeaderCell>
              </TableHeader>
              {stubLeases.map((lease) => (
                <TableRow key={lease.id}>
                  <TableCell style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: '11px' }}>{lease.id}</TableCell>
                  <TableCell>{lease.resource}</TableCell>
                  <TableCell>◈ {lease.rate}</TableCell>
                  <TableCell>{lease.term}</TableCell>
                  <TableCell>
                    <VerifiedBadge>{lease.status}</VerifiedBadge>
                  </TableCell>
                </TableRow>
              ))}
            </Table>
          </>
        );

      case 'venue':
        return (
          <>
            <SectionHeader>
              <SectionTitle>Your Venues</SectionTitle>
              <PrimaryButton>+ Create Venue</PrimaryButton>
            </SectionHeader>
            {stubVenues.length > 0 ? (
              stubVenues.map((venue) => (
                <VenueCard key={venue.id}>
                  <VenueCardHeader>
                    <VenueCardTitle>{venue.name}</VenueCardTitle>
                    <TrustBadge $tier={venue.status === 'ACTIVE' ? 'gold' : 'bronze'}>
                      {venue.status}
                    </TrustBadge>
                  </VenueCardHeader>
                  <VenueStatsGrid>
                    <VenueStat>
                      <VenueStatLabel>Listings</VenueStatLabel>
                      <VenueStatValue>{venue.listings}</VenueStatValue>
                    </VenueStat>
                    <VenueStat>
                      <VenueStatLabel>Volume (24h)</VenueStatLabel>
                      <VenueStatValue>◈ {venue.volume24h.toLocaleString()}</VenueStatValue>
                    </VenueStat>
                    <VenueStat>
                      <VenueStatLabel>Fee Rate</VenueStatLabel>
                      <VenueStatValue>{venue.feeRate}%</VenueStatValue>
                    </VenueStat>
                  </VenueStatsGrid>
                  <VenueInfoRow>
                    <VenueStatLabel>Allowed Tiers:</VenueStatLabel>
                    <VenueTiers>{venue.allowedTiers.join(', ')}</VenueTiers>
                  </VenueInfoRow>
                  <VenueActions>
                    <SecondaryButton>Edit Config</SecondaryButton>
                    <SecondaryButton>View Analytics</SecondaryButton>
                  </VenueActions>
                </VenueCard>
              ))
            ) : (
              <EmptyState>
                <EmptyIcon>+</EmptyIcon>
                <EmptyTitle>Create Your Market Venue</EmptyTitle>
                <EmptyText>
                  Set up a venue to host listings, manage trust tiers, and earn fees from trades.
                </EmptyText>
                <PrimaryButton>+ Create Market Venue</PrimaryButton>
              </EmptyState>
            )}
          </>
        );

      case 'verification':
        return (
          <>
            <SectionHeader>
              <SectionTitle>Listing Verification</SectionTitle>
              <SecondaryButton onClick={() => navigateToDeepLink(deepLinks.verify.receipts())}>
                Open Verify App
              </SecondaryButton>
            </SectionHeader>
            <Table>
              <TableHeader>
                <TableHeaderCell>Listing</TableHeaderCell>
                <TableHeaderCell>Receipt</TableHeaderCell>
                <TableHeaderCell>Status</TableHeaderCell>
                <TableHeaderCell>Anchored</TableHeaderCell>
                <TableHeaderCell></TableHeaderCell>
              </TableHeader>
              {stubVerifications.map((verification) => (
                <TableRow key={verification.listingId}>
                  <TableCell style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: '11px' }}>{verification.listingId}</TableCell>
                  <TableCell style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: '11px' }}>{verification.receiptId}</TableCell>
                  <TableCell>
                    <VerifiedBadge>{verification.status}</VerifiedBadge>
                  </TableCell>
                  <TableCell>
                    {verification.anchored ? `✓ ${verification.anchored}` : '—'}
                  </TableCell>
                  <TableCell>
                    <SecondaryButton
                      onClick={() => navigateToDeepLink(deepLinks.verify.receipt(verification.receiptId))}
                    >
                      View
                    </SecondaryButton>
                  </TableCell>
                </TableRow>
              ))}
            </Table>
          </>
        );

      case 'vault':
        return (
          <>
            <SectionHeader>
              <SectionTitle>Vault Quick View</SectionTitle>
              <SecondaryButton onClick={() => navigateToDeepLink(deepLinks.vault.overview())}>
                Open Vault App
              </SecondaryButton>
            </SectionHeader>
            <VaultGrid>
              <VaultCard>
                <VaultLabel>Collateral</VaultLabel>
                <VaultValue>◈ {stubVaultSummary.collateral.toLocaleString()}</VaultValue>
              </VaultCard>
              <VaultCard>
                <VaultLabel>Credits</VaultLabel>
                <VaultValue>⬡ {stubVaultSummary.credits.toLocaleString()}</VaultValue>
              </VaultCard>
              <VaultCard>
                <VaultLabel>Trust Tier</VaultLabel>
                <VaultValue style={{ fontSize: '16px' }}>
                  <TrustBadge $tier="silver">{stubVaultSummary.trustTier}</TrustBadge>
                </VaultValue>
              </VaultCard>
              <VaultCard>
                <VaultLabel>Runway</VaultLabel>
                <VaultValue>~{stubVaultSummary.runway}<VaultUnit>days</VaultUnit></VaultValue>
              </VaultCard>
            </VaultGrid>
          </>
        );

      default:
        return null;
    }
  };

  return (
    <Container>
      <Header>
        <HeaderTop>
          <TitleRow>
            <Icon>⬡</Icon>
            <Title>Exchange</Title>
          </TitleRow>
          <TrustBadge $tier="silver">Silver</TrustBadge>
        </HeaderTop>
        <SubtitleRow>
          <Subtitle>Venue: Local Desk</Subtitle>
          <LiveDot />
          <Subtitle>Connected</Subtitle>
        </SubtitleRow>
      </Header>

      <TabBar>
        {tabs.map((tab) => (
          <Tab
            key={tab.id}
            $active={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </Tab>
        ))}
      </TabBar>

      <ContentArea>{renderTabContent()}</ContentArea>

      <Footer>
        <FooterItem>⬡ EXCHANGE v0.1.0</FooterItem>
        <FooterItem>Trust: Silver</FooterItem>
        <FooterItem>INSTANCE: EXC-{id.slice(0, 4).toUpperCase()}</FooterItem>
      </Footer>

      {/* Onboarding Modal */}
      <AnimatePresence>
        {showOnboarding && (
          <ModalOverlay
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <ModalContent
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ duration: 0.25, ease: [0.25, 0.46, 0.45, 0.94] }}
            >
              <ModalHeader>
                <ModalTitle>Create your economy.</ModalTitle>
                <ModalSubtitle>
                  Build, verify, and trade proof-backed assets.
                </ModalSubtitle>
              </ModalHeader>
              <ModalBody>
                <StepList>
                  <StepItem>
                    <StepNumber />
                    <StepContent>
                      <StepTitle>Deposit Collateral</StepTitle>
                      <StepDescription>
                        Unlock credits by staking collateral. Your risk budget
                        determines trade capacity.
                      </StepDescription>
                    </StepContent>
                  </StepItem>
                  <StepItem>
                    <StepNumber />
                    <StepContent>
                      <StepTitle>Run Fab Swarms</StepTitle>
                      <StepDescription>
                        Mint proof-backed assets. Each passes quality gates and
                        anchors verification receipts.
                      </StepDescription>
                    </StepContent>
                  </StepItem>
                  <StepItem>
                    <StepNumber />
                    <StepContent>
                      <StepTitle>List, Lease, Earn</StepTitle>
                      <StepDescription>
                        Sell assets, lease capacity, and reinvest liquidity into
                        your next production run.
                      </StepDescription>
                    </StepContent>
                  </StepItem>
                </StepList>
              </ModalBody>
              <ModalFooter>
                <PrimaryButton onClick={handleDismissOnboarding}>
                  Get Started
                </PrimaryButton>
              </ModalFooter>
            </ModalContent>
          </ModalOverlay>
        )}
      </AnimatePresence>
    </Container>
  );
}
