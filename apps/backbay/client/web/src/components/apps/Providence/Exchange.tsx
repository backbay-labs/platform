'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import styled, { keyframes } from 'styled-components';
import { SearchFilters } from './SearchFilters';
import { ListingsGrid } from './ListingsGrid';
import type { ProvidenceListing, ListingFilters } from './types';

// Providence color palette
const PROVIDENCE = {
  navy: '#0A1628',
  navyLight: '#142440',
  navyMid: '#1A2D4A',
  gold: '#C9A227',
  goldDim: '#9E7D1E',
  goldGlow: '#C9A22733',
  parchment: '#F5F0E6',
  parchmentDim: '#E8E0D0',
  parchmentMuted: '#C5BBA8',
} as const;

const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(12px); }
  to { opacity: 1; transform: translateY(0); }
`;

const Container = styled.div`
  padding: 24px;
  animation: ${fadeIn} 0.4s ease-out;
  min-height: 100%;
`;

const Header = styled.div`
  margin-bottom: 24px;
`;

const HeaderTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
`;

const Heading = styled.h1`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 24px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: ${PROVIDENCE.parchment};
  margin: 0;
  text-transform: uppercase;
  display: flex;
  align-items: center;
  gap: 12px;
`;

const HeadingIcon = styled.span`
  font-size: 20px;
  color: ${PROVIDENCE.gold};
`;

const Subheading = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: ${PROVIDENCE.parchmentDim};
  margin: 0;
  letter-spacing: 0.02em;
`;

const StatsBar = styled.div`
  display: flex;
  gap: 24px;
  padding: 12px 16px;
  background: ${PROVIDENCE.navyLight};
  border: 1px solid ${PROVIDENCE.gold}15;
  border-radius: 3px;
  margin-bottom: 24px;
`;

const StatItem = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const StatValue = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 16px;
  font-weight: 700;
  color: ${PROVIDENCE.gold};
`;

const StatLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${PROVIDENCE.parchmentMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const ViewToggle = styled.div`
  display: flex;
  gap: 4px;
  background: ${PROVIDENCE.navyLight};
  border: 1px solid ${PROVIDENCE.gold}22;
  border-radius: 3px;
  padding: 2px;
`;

const ViewButton = styled.button<{ $active: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  padding: 6px 12px;
  background: ${({ $active }) => ($active ? PROVIDENCE.gold + '22' : 'transparent')};
  border: none;
  border-radius: 2px;
  color: ${({ $active }) => ($active ? PROVIDENCE.gold : PROVIDENCE.parchmentMuted)};
  cursor: pointer;
  transition: all 0.15s ease;
  text-transform: uppercase;
  letter-spacing: 0.05em;

  &:hover {
    color: ${PROVIDENCE.gold};
  }
`;

// API endpoint
const API_BASE = '/api/v1/providence';

// Default filters
const DEFAULT_FILTERS: ListingFilters = {
  search: '',
  serviceType: null,
  sortBy: 'newest',
  verifiedOnly: false,
  tags: [],
};

interface ExchangeProps {
  onNavigate?: (view: string) => void;
  onSelectListing?: (listingId: string) => void;
}

export function Exchange({ onNavigate, onSelectListing }: ExchangeProps) {
  const [listings, setListings] = useState<ProvidenceListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<ListingFilters>(DEFAULT_FILTERS);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Fetch listings from API
  const fetchListings = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_BASE}/listings`);

      if (!response.ok) {
        throw new Error(`Failed to fetch listings: ${response.statusText}`);
      }

      const data = await response.json();
      setListings(data.data || data.listings || data || []);
    } catch (err) {
      console.error('Error fetching listings:', err);
      setError(err instanceof Error ? err.message : 'Failed to load listings');

      // Use mock data as fallback for development
      setListings(MOCK_LISTINGS);
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial fetch
  useEffect(() => {
    fetchListings();
  }, [fetchListings]);

  // Filter and sort listings client-side
  const filteredListings = useMemo(() => {
    let result = [...listings];

    // Search filter
    if (filters.search) {
      const searchLower = filters.search.toLowerCase();
      result = result.filter(
        (listing) =>
          listing.title.toLowerCase().includes(searchLower) ||
          listing.description.toLowerCase().includes(searchLower)
      );
    }

    // Service type filter
    if (filters.serviceType) {
      result = result.filter(
        (listing) => listing.service_type === filters.serviceType
      );
    }

    // Verified only filter
    if (filters.verifiedOnly) {
      result = result.filter((listing) => listing.is_verified);
    }

    // Tags filter
    if (filters.tags.length > 0) {
      result = result.filter((listing) =>
        filters.tags.some((tag) => listing.tags.includes(tag))
      );
    }

    // Sorting
    switch (filters.sortBy) {
      case 'newest':
        result.sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        break;
      case 'popular':
        result.sort((a, b) => b.jobs_completed - a.jobs_completed);
        break;
      case 'price-asc':
        result.sort((a, b) => a.price_amount - b.price_amount);
        break;
      case 'price-desc':
        result.sort((a, b) => b.price_amount - a.price_amount);
        break;
    }

    return result;
  }, [listings, filters]);

  // Handle listing click - navigate to detail view
  const handleListingClick = useCallback((listing: ProvidenceListing) => {
    if (onSelectListing) {
      onSelectListing(listing.id);
    }
  }, [onSelectListing]);

  // Calculate stats
  const stats = useMemo(() => {
    const totalListings = listings.length;
    const verifiedListings = listings.filter((l) => l.is_verified).length;
    const ratingsWithValues = listings.filter((l) => l.average_rating !== null);
    const avgRating =
      ratingsWithValues.length > 0
        ? (
            ratingsWithValues.reduce((sum, l) => sum + (l.average_rating || 0), 0) / ratingsWithValues.length
          ).toFixed(1)
        : '-';

    return { totalListings, verifiedListings, avgRating };
  }, [listings]);

  return (
    <Container>
      <Header>
        <HeaderTop>
          <div>
            <Heading>
              <HeadingIcon>◈</HeadingIcon>
              Exchange
            </Heading>
            <Subheading>
              Browse and discover security services from verified providers
            </Subheading>
          </div>
          <ViewToggle>
            <ViewButton
              $active={viewMode === 'grid'}
              onClick={() => setViewMode('grid')}
            >
              Grid
            </ViewButton>
            <ViewButton
              $active={viewMode === 'list'}
              onClick={() => setViewMode('list')}
            >
              List
            </ViewButton>
          </ViewToggle>
        </HeaderTop>
      </Header>

      <StatsBar>
        <StatItem>
          <StatValue>{stats.totalListings}</StatValue>
          <StatLabel>Total Listings</StatLabel>
        </StatItem>
        <StatItem>
          <StatValue>{stats.verifiedListings}</StatValue>
          <StatLabel>Verified</StatLabel>
        </StatItem>
        <StatItem>
          <StatValue>{stats.avgRating}</StatValue>
          <StatLabel>Avg Rating</StatLabel>
        </StatItem>
        <StatItem>
          <StatValue>{filteredListings.length}</StatValue>
          <StatLabel>Matching</StatLabel>
        </StatItem>
      </StatsBar>

      <SearchFilters filters={filters} onFiltersChange={setFilters} />

      <ListingsGrid
        listings={filteredListings}
        loading={loading}
        error={error}
        onRetry={fetchListings}
        onListingClick={handleListingClick}
      />
    </Container>
  );
}

// Mock data for development/fallback - using new API types
const MOCK_LISTINGS: ProvidenceListing[] = [
  {
    id: 'lst-001',
    node_id: 'node-aegis-001',
    title: 'Comprehensive Smart Contract Audit',
    description:
      'Full security audit for Solidity smart contracts including vulnerability assessment, gas optimization, and detailed report with recommendations.',
    service_type: 'audit',
    pricing_model: 'fixed',
    price_amount: 5000,
    price_currency: 'USD',
    delivery_time_hours: 168,
    scope: 'Full codebase review up to 2000 lines',
    deliverables: ['Detailed audit report', 'Vulnerability assessment', 'Gas optimization recommendations', 'Code review findings'],
    min_asset_value: null,
    supported_chains: ['ethereum', 'polygon', 'arbitrum'],
    supported_asset_types: ['defi', 'nft', 'dao'],
    tags: ['smart-contract', 'defi', 'security'],
    status: 'active',
    jobs_completed: 47,
    average_rating: 4.8,
    created_at: '2025-12-15T10:00:00Z',
    updated_at: '2025-12-20T14:30:00Z',
    receipt_hash: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2',
    artifact_hash: 'b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3',
    signer_node_id: 'node-aegis-001',
    signed_at: '2025-12-15T10:30:00Z',
    is_verified: true,
  },
  {
    id: 'lst-002',
    node_id: 'node-sentinel-002',
    title: '24/7 DeFi Protocol Monitoring',
    description:
      'Real-time monitoring service for DeFi protocols with instant alerts, anomaly detection, and incident response support.',
    service_type: 'monitoring',
    pricing_model: 'subscription',
    price_amount: 1500,
    price_currency: 'USD',
    delivery_time_hours: 24,
    scope: 'Continuous protocol monitoring',
    deliverables: ['Real-time alerts', 'Weekly reports', 'Incident response support', 'Anomaly detection'],
    min_asset_value: 100000,
    supported_chains: ['ethereum', 'bsc', 'avalanche'],
    supported_asset_types: ['defi', 'lending', 'dex'],
    tags: ['defi', 'infrastructure', 'security'],
    status: 'active',
    jobs_completed: 23,
    average_rating: 4.6,
    created_at: '2025-12-10T08:00:00Z',
    updated_at: '2025-12-18T11:00:00Z',
    receipt_hash: 'c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4',
    artifact_hash: 'd4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5',
    signer_node_id: 'node-sentinel-002',
    signed_at: '2025-12-10T08:30:00Z',
    is_verified: true,
  },
  {
    id: 'lst-003',
    node_id: 'node-providence-003',
    title: 'Threat Detection & Response',
    description:
      'Advanced threat detection service with machine learning-powered analysis and rapid incident response for blockchain protocols.',
    service_type: 'threat_detection',
    pricing_model: 'subscription',
    price_amount: 2500,
    price_currency: 'USD',
    delivery_time_hours: 1,
    scope: 'Real-time threat monitoring',
    deliverables: ['24/7 threat monitoring', 'ML-powered analysis', 'Incident response', 'Monthly threat reports'],
    min_asset_value: 500000,
    supported_chains: ['ethereum', 'polygon', 'optimism', 'arbitrum'],
    supported_asset_types: ['defi', 'bridge', 'dao'],
    tags: ['threat-detection', 'ai', 'security'],
    status: 'active',
    jobs_completed: 89,
    average_rating: 4.9,
    created_at: '2025-12-08T15:00:00Z',
    updated_at: '2025-12-19T09:45:00Z',
    receipt_hash: 'e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6',
    artifact_hash: 'f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7',
    signer_node_id: 'node-providence-003',
    signed_at: '2025-12-08T15:30:00Z',
    is_verified: true,
  },
  {
    id: 'lst-004',
    node_id: 'node-crypto-audit-004',
    title: 'NFT Collection Security Review',
    description:
      'Security review for NFT smart contracts including minting logic, royalty mechanisms, and marketplace integrations.',
    service_type: 'audit',
    pricing_model: 'fixed',
    price_amount: 2000,
    price_currency: 'USD',
    delivery_time_hours: 72,
    scope: 'NFT contract review',
    deliverables: ['Security audit report', 'Minting logic review', 'Royalty mechanism analysis'],
    min_asset_value: null,
    supported_chains: ['ethereum', 'polygon', 'solana'],
    supported_asset_types: ['nft'],
    tags: ['nft', 'smart-contract', 'security'],
    status: 'active',
    jobs_completed: 31,
    average_rating: 4.5,
    created_at: '2025-12-05T12:00:00Z',
    updated_at: '2025-12-17T16:20:00Z',
    receipt_hash: 'a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8',
    artifact_hash: 'b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9',
    signer_node_id: 'node-crypto-audit-004',
    signed_at: '2025-12-05T12:30:00Z',
    is_verified: true,
  },
  {
    id: 'lst-005',
    node_id: 'node-bridgeguard-005',
    title: 'Cross-Chain Bridge Security Assessment',
    description:
      'Specialized security assessment for cross-chain bridges including message verification, fund custody, and oracle reliability.',
    service_type: 'audit',
    pricing_model: 'fixed',
    price_amount: 8000,
    price_currency: 'USD',
    delivery_time_hours: 336,
    scope: 'Complete bridge security assessment',
    deliverables: ['Bridge architecture review', 'Message verification audit', 'Oracle reliability assessment', 'Fund custody analysis'],
    min_asset_value: 1000000,
    supported_chains: ['ethereum', 'bsc', 'avalanche', 'fantom'],
    supported_asset_types: ['bridge', 'cross-chain'],
    tags: ['cross-chain', 'infrastructure', 'security'],
    status: 'active',
    jobs_completed: 15,
    average_rating: 4.7,
    created_at: '2025-12-01T09:00:00Z',
    updated_at: '2025-12-15T13:00:00Z',
    receipt_hash: 'c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0',
    artifact_hash: 'd0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1',
    signer_node_id: 'node-bridgeguard-005',
    signed_at: '2025-12-01T09:30:00Z',
    is_verified: true,
  },
  {
    id: 'lst-006',
    node_id: 'node-compliance-006',
    title: 'Regulatory Compliance Assessment',
    description:
      'Full compliance assessment for blockchain projects including policy development, regulatory analysis, and certification support.',
    service_type: 'compliance',
    pricing_model: 'fixed',
    price_amount: 15000,
    price_currency: 'USD',
    delivery_time_hours: 720,
    scope: 'Comprehensive compliance review',
    deliverables: ['Compliance report', 'Policy recommendations', 'Regulatory risk assessment'],
    min_asset_value: null,
    supported_chains: ['ethereum', 'polygon'],
    supported_asset_types: ['defi', 'dao', 'token'],
    tags: ['compliance', 'infrastructure'],
    status: 'active',
    jobs_completed: 8,
    average_rating: 4.4,
    created_at: '2025-11-28T14:00:00Z',
    updated_at: '2025-12-10T10:30:00Z',
    receipt_hash: null,
    artifact_hash: null,
    signer_node_id: null,
    signed_at: null,
    is_verified: false,
  },
  {
    id: 'lst-007',
    node_id: 'node-pentest-007',
    title: 'Penetration Testing Service',
    description:
      'Professional penetration testing for blockchain applications including smart contracts, dApps, and infrastructure components.',
    service_type: 'penetration_testing',
    pricing_model: 'hourly',
    price_amount: 250,
    price_currency: 'USD',
    delivery_time_hours: 80,
    scope: 'Full-stack penetration testing',
    deliverables: ['Penetration test report', 'Vulnerability findings', 'Remediation guidance'],
    min_asset_value: null,
    supported_chains: ['ethereum', 'polygon', 'arbitrum', 'optimism'],
    supported_asset_types: ['defi', 'nft', 'dapp'],
    tags: ['pentesting', 'security', 'infrastructure'],
    status: 'active',
    jobs_completed: 19,
    average_rating: 4.3,
    created_at: '2025-11-25T11:00:00Z',
    updated_at: '2025-12-08T15:45:00Z',
    receipt_hash: 'e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2',
    artifact_hash: 'f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3',
    signer_node_id: 'node-pentest-007',
    signed_at: '2025-11-25T11:30:00Z',
    is_verified: true,
  },
  {
    id: 'lst-008',
    node_id: 'node-bounty-008',
    title: 'Bug Bounty Program Management',
    description:
      'Comprehensive bug bounty program setup and management including scope definition, triage, and researcher coordination.',
    service_type: 'bug_bounty',
    pricing_model: 'per_asset',
    price_amount: 5000,
    price_currency: 'USD',
    delivery_time_hours: 168,
    scope: 'Bug bounty program setup and management',
    deliverables: ['Program setup', 'Triage support', 'Researcher coordination', 'Monthly reports'],
    min_asset_value: 500000,
    supported_chains: ['ethereum', 'polygon', 'bsc', 'avalanche'],
    supported_asset_types: ['defi', 'nft', 'dao', 'token'],
    tags: ['bug-bounty', 'security', 'community'],
    status: 'active',
    jobs_completed: 27,
    average_rating: 4.6,
    created_at: '2025-11-20T08:00:00Z',
    updated_at: '2025-12-05T12:00:00Z',
    receipt_hash: 'a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4',
    artifact_hash: 'b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5',
    signer_node_id: 'node-bounty-008',
    signed_at: '2025-11-20T08:30:00Z',
    is_verified: true,
  },
];
