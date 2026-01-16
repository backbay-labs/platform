'use client';

import { useState, useMemo } from 'react';
import styled from 'styled-components';
import { navigateToDeepLink, deepLinks } from '@/lib/deepLink';
import type { TrendingItem, VenueInfo, OpportunitySignal } from '@/types/entities';
import {
  stubTrendingAssets,
  stubTrendingRealms,
  stubTrendingStyles,
  stubVenues,
  stubOpportunities,
  indexedCount,
} from './stubData';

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

  &:hover {
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

// Content Area
const ContentArea = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 16px 20px;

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

// Search Bar
const SearchContainer = styled.div`
  margin-bottom: 20px;
`;

const SearchInput = styled.input`
  width: 100%;
  padding: 12px 16px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textBase};
  transition: all 0.15s ease;

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
    box-shadow: 0 0 0 1px ${({ theme }) => theme.colors.goldGlow};
  }
`;

// Category Filters
const CategoryBar = styled.div`
  display: flex;
  gap: 8px;
  margin-bottom: 20px;
`;

const CategoryButton = styled.button<{ $active: boolean }>`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 10px;
  font-weight: 600;
  padding: 8px 16px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  ${({ $active, theme }) =>
    $active
      ? `
        background: ${theme.colors.goldGlow};
        border: 1px solid ${theme.colors.gold};
        color: ${theme.colors.gold};
      `
      : `
        background: transparent;
        border: 1px solid ${theme.colors.borderMid};
        color: ${theme.colors.textDim};
        &:hover { border-color: ${theme.colors.textMuted}; color: ${theme.colors.textBase}; }
      `}
`;

// Section Titles
const SectionTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0 0 12px 0;
`;

// Trending Grid
const TrendingGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 12px;
  margin-bottom: 24px;
`;

const TrendingCard = styled.div`
  padding: 16px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const DeltaBadge = styled.span<{ $positive: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ $positive }) => ($positive ? '#2ecc71' : '#ff6b6b')};
  display: flex;
  align-items: center;
  gap: 2px;
  margin-bottom: 8px;
`;

const TrendingName = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBright};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-bottom: 4px;
`;

const TrendingValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

const TrendingAction = styled.button`
  width: 100%;
  margin-top: 10px;
  padding: 6px 0;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

// Venue List
const VenueList = styled.div`
  display: flex;
  flex-direction: column;
  margin-bottom: 24px;
`;

const VenueRow = styled.div`
  display: grid;
  grid-template-columns: 1fr 100px 100px 40px;
  gap: 16px;
  padding: 12px 0;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  align-items: center;

  &:last-child {
    border-bottom: none;
  }

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
    margin: 0 -12px;
    padding-left: 12px;
    padding-right: 12px;
  }
`;

const VenueName = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBright};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const VenueStat = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: right;
`;

const VenueAction = styled.button`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 14px;
  padding: 4px 8px;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

// Opportunity List
const OpportunityList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 24px;
`;

const OpportunityCard = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 2px;
`;

const OpportunityIcon = styled.span<{ $type: OpportunitySignal['type'] }>`
  font-size: 16px;
  color: ${({ $type, theme }) => {
    switch ($type) {
      case 'demand':
        return '#2ecc71';
      case 'price':
        return theme.colors.gold;
      case 'new':
        return theme.colors.steelBright;
      default:
        return theme.colors.textMuted;
    }
  }};
`;

const OpportunityMessage = styled.span`
  flex: 1;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
`;

// Empty State
const EmptyState = styled.div`
  padding: 40px 20px;
  text-align: center;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textMuted};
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
// Component
// ============================================================================

type TabId = 'discover' | 'trending' | 'routes';
type CategoryId = 'ALL' | 'REALMS' | 'VENUES' | 'ASSETS' | 'INDICES' | 'STYLES';

interface AtlasProps {
  id: string;
}

const categories: { id: CategoryId; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'REALMS', label: 'Realms' },
  { id: 'VENUES', label: 'Venues' },
  { id: 'ASSETS', label: 'Assets' },
  { id: 'INDICES', label: 'Indices' },
  { id: 'STYLES', label: 'Styles' },
];

export function Atlas({ id }: AtlasProps) {
  const [activeTab, setActiveTab] = useState<TabId>('discover');
  const [category, setCategory] = useState<CategoryId>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredTrending = useMemo(() => {
    let items: TrendingItem[] = [];

    if (category === 'ALL' || category === 'ASSETS') {
      items = [...items, ...stubTrendingAssets];
    }
    if (category === 'ALL' || category === 'REALMS') {
      items = [...items, ...stubTrendingRealms];
    }
    if (category === 'ALL' || category === 'STYLES') {
      items = [...items, ...stubTrendingStyles];
    }

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      items = items.filter((item) =>
        item.name.toLowerCase().includes(query)
      );
    }

    return items.sort((a, b) => b.delta_percent - a.delta_percent);
  }, [category, searchQuery]);

  const filteredVenues = useMemo(() => {
    if (category !== 'ALL' && category !== 'VENUES') return [];

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      return stubVenues.filter((venue) =>
        venue.name.toLowerCase().includes(query)
      );
    }

    return stubVenues;
  }, [category, searchQuery]);

  const formatVolume = (volume: number) => {
    if (volume >= 1000) {
      return `${Math.round(volume / 1000)}K`;
    }
    return volume.toString();
  };

  const getOpportunityIcon = (type: OpportunitySignal['type']) => {
    switch (type) {
      case 'demand':
        return '↑';
      case 'price':
        return '◈';
      case 'new':
        return '★';
      default:
        return '•';
    }
  };

  const handleTrendingClick = (item: TrendingItem) => {
    if (item.category === 'REALMS') {
      navigateToDeepLink(deepLinks.play.realm(item.id));
    } else if (item.category === 'ASSETS') {
      navigateToDeepLink(deepLinks.exchange.listing(item.id));
    }
    // Styles and Indices stay in ATLAS for now
  };

  const handleVenueClick = (venue: VenueInfo) => {
    navigateToDeepLink(deepLinks.exchange.venue(venue.id));
  };

  return (
    <Container>
      <Header>
        <TitleRow>
          <Icon>◬</Icon>
          <Title>Atlas</Title>
        </TitleRow>
      </Header>

      <TabBar>
        <Tab $active={activeTab === 'discover'} onClick={() => setActiveTab('discover')}>
          ◬ Discover
        </Tab>
        <Tab $active={activeTab === 'trending'} onClick={() => setActiveTab('trending')}>
          Trending
        </Tab>
        <Tab $active={activeTab === 'routes'} onClick={() => setActiveTab('routes')}>
          Routes
        </Tab>
      </TabBar>

      <ContentArea>
        <SearchContainer>
          <SearchInput
            type="text"
            placeholder="Search realms, venues, assets, styles..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </SearchContainer>

        <CategoryBar>
          {categories.map((cat) => (
            <CategoryButton
              key={cat.id}
              $active={category === cat.id}
              onClick={() => setCategory(cat.id)}
            >
              {cat.label}
            </CategoryButton>
          ))}
        </CategoryBar>

        {activeTab === 'discover' && (
          <>
            {filteredTrending.length > 0 && (
              <>
                <SectionTitle>
                  {category === 'ALL' ? 'Trending' : `Trending ${category}`}
                </SectionTitle>
                <TrendingGrid>
                  {filteredTrending.slice(0, 6).map((item) => (
                    <TrendingCard
                      key={item.id}
                      onClick={() => handleTrendingClick(item)}
                    >
                      <DeltaBadge $positive={item.delta_percent >= 0}>
                        {item.delta_percent >= 0 ? '▲' : '▼'} {Math.abs(item.delta_percent)}%
                      </DeltaBadge>
                      <TrendingName>{item.name}</TrendingName>
                      {item.value > 0 && (
                        <TrendingValue>◈ {item.value.toLocaleString()}</TrendingValue>
                      )}
                      <TrendingAction>View</TrendingAction>
                    </TrendingCard>
                  ))}
                </TrendingGrid>
              </>
            )}

            {filteredVenues.length > 0 && (
              <>
                <SectionTitle>Trending Venues</SectionTitle>
                <VenueList>
                  {filteredVenues.map((venue) => (
                    <VenueRow key={venue.id}>
                      <VenueName>{venue.name}</VenueName>
                      <VenueStat>Vol: ◈ {formatVolume(venue.volume)}</VenueStat>
                      <VenueStat>Listings: {venue.listings_count}</VenueStat>
                      <VenueAction onClick={() => handleVenueClick(venue)}>→</VenueAction>
                    </VenueRow>
                  ))}
                </VenueList>
              </>
            )}

            {category === 'ALL' && (
              <>
                <SectionTitle>Opportunity Signals (alpha inputs)</SectionTitle>
                <OpportunityList>
                  {stubOpportunities.map((opp) => (
                    <OpportunityCard key={opp.id}>
                      <OpportunityIcon $type={opp.type}>
                        {getOpportunityIcon(opp.type)}
                      </OpportunityIcon>
                      <OpportunityMessage>{opp.message}</OpportunityMessage>
                    </OpportunityCard>
                  ))}
                </OpportunityList>
              </>
            )}

            {filteredTrending.length === 0 && filteredVenues.length === 0 && (
              <EmptyState>
                No results found for &quot;{searchQuery}&quot; in {category.toLowerCase()}
              </EmptyState>
            )}
          </>
        )}

        {activeTab === 'trending' && (
          <>
            <SectionTitle>All Trending Items</SectionTitle>
            <TrendingGrid>
              {filteredTrending.map((item) => (
                <TrendingCard
                  key={item.id}
                  onClick={() => handleTrendingClick(item)}
                >
                  <DeltaBadge $positive={item.delta_percent >= 0}>
                    {item.delta_percent >= 0 ? '▲' : '▼'} {Math.abs(item.delta_percent)}%
                  </DeltaBadge>
                  <TrendingName>{item.name}</TrendingName>
                  {item.value > 0 && (
                    <TrendingValue>◈ {item.value.toLocaleString()}</TrendingValue>
                  )}
                  <TrendingAction>View</TrendingAction>
                </TrendingCard>
              ))}
            </TrendingGrid>
          </>
        )}

        {activeTab === 'routes' && (
          <EmptyState>
            Trade routes coming soon. This feature will show optimal paths for asset movement and arbitrage opportunities across venues.
          </EmptyState>
        )}
      </ContentArea>

      <Footer>
        <FooterItem>◬ ATLAS v0.1.0</FooterItem>
        <FooterItem>INDEXED: {indexedCount.toLocaleString()}</FooterItem>
        <FooterItem>INSTANCE: ATL-{id.slice(0, 4).toUpperCase()}</FooterItem>
      </Footer>
    </Container>
  );
}
