'use client';

import { useState, useCallback } from 'react';
import styled, { keyframes } from 'styled-components';
import { Exchange } from './Exchange';
import { ListingDetail } from './ListingDetail';
import type { ProvidenceView } from './types';

// Providence color palette - Commonwealth civic aesthetic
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

interface ProvidenceProps {
  id: string;
}

// Animations
const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

const slideIn = keyframes`
  from { transform: translateX(-10px); opacity: 0; }
  to { transform: translateX(0); opacity: 1; }
`;

// Layout
const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${PROVIDENCE.navy};
  overflow: hidden;
`;

const Header = styled.header`
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 20px;
  background: linear-gradient(180deg, ${PROVIDENCE.navyLight} 0%, ${PROVIDENCE.navy} 100%);
  border-bottom: 1px solid ${PROVIDENCE.gold}33;
  position: relative;

  /* Decorative gold line at top */
  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 2px;
    background: linear-gradient(90deg, transparent, ${PROVIDENCE.gold}88, transparent);
  }
`;

const Logo = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
`;

const LogoShield = styled.div`
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, ${PROVIDENCE.gold}22 0%, ${PROVIDENCE.gold}11 100%);
  border: 1px solid ${PROVIDENCE.gold}44;
  border-radius: 4px;
  color: ${PROVIDENCE.gold};
  font-size: 18px;
  text-shadow: 0 0 8px ${PROVIDENCE.gold}66;
`;

const LogoText = styled.div`
  display: flex;
  flex-direction: column;
`;

const LogoTitle = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${PROVIDENCE.parchment};
`;

const LogoSubtitle = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${PROVIDENCE.gold};
  opacity: 0.8;
`;

const HeaderRight = styled.div`
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 16px;
`;

const HeaderStat = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
`;

const StatValue = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  font-weight: 600;
  color: ${PROVIDENCE.gold};
`;

const StatLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${PROVIDENCE.parchmentMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const MainContent = styled.div`
  flex: 1;
  display: flex;
  overflow: hidden;
`;

const Sidebar = styled.nav`
  width: 200px;
  background: ${PROVIDENCE.navyLight};
  border-right: 1px solid ${PROVIDENCE.gold}22;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
`;

const SidebarSection = styled.div`
  padding: 16px 0;
  border-bottom: 1px solid ${PROVIDENCE.gold}11;
`;

const SidebarTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${PROVIDENCE.parchmentMuted};
  padding: 0 16px 10px;
`;

const NavItem = styled.button<{ $active?: boolean }>`
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 16px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  background: ${({ $active }) =>
    $active ? `${PROVIDENCE.gold}15` : 'transparent'};
  border: none;
  border-left: 2px solid ${({ $active }) =>
    $active ? PROVIDENCE.gold : 'transparent'};
  color: ${({ $active }) =>
    $active ? PROVIDENCE.parchment : PROVIDENCE.parchmentDim};
  cursor: pointer;
  transition: all 0.15s ease;
  text-align: left;

  &:hover {
    background: ${PROVIDENCE.gold}11;
    color: ${PROVIDENCE.parchment};
  }
`;

const NavIcon = styled.span`
  font-size: 16px;
  width: 20px;
  text-align: center;
`;

const NavBadge = styled.span`
  margin-left: auto;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 2px 6px;
  background: ${PROVIDENCE.gold}22;
  border: 1px solid ${PROVIDENCE.gold}33;
  border-radius: 2px;
  color: ${PROVIDENCE.gold};
`;

const SidebarFooter = styled.div`
  margin-top: auto;
  padding: 16px;
  border-top: 1px solid ${PROVIDENCE.gold}11;
`;

const FooterLink = styled.button`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 8px 0;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${PROVIDENCE.parchmentMuted};
  background: none;
  border: none;
  cursor: pointer;
  text-align: left;
  transition: color 0.15s ease;

  &:hover {
    color: ${PROVIDENCE.gold};
  }
`;

const MainArea = styled.main`
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  background: ${PROVIDENCE.navy};
  animation: ${fadeIn} 0.3s ease-out;

  &::-webkit-scrollbar {
    width: 8px;
  }
  &::-webkit-scrollbar-track {
    background: ${PROVIDENCE.navy};
  }
  &::-webkit-scrollbar-thumb {
    background: ${PROVIDENCE.gold}33;
    border-radius: 4px;
    &:hover {
      background: ${PROVIDENCE.gold}55;
    }
  }
`;

// Placeholder content for other views
const PlaceholderSection = styled.div`
  padding: 40px;
  text-align: center;
  animation: ${slideIn} 0.3s ease-out;
`;

const PlaceholderIcon = styled.div`
  font-size: 48px;
  margin-bottom: 16px;
  opacity: 0.6;
`;

const PlaceholderTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 24px;
  font-weight: 600;
  color: ${PROVIDENCE.parchment};
  margin: 0 0 8px;
`;

const PlaceholderText = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 14px;
  color: ${PROVIDENCE.parchmentDim};
  margin: 0;
  max-width: 400px;
  margin: 0 auto;
  line-height: 1.6;
`;

const Footer = styled.footer`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 20px;
  background: ${PROVIDENCE.navyLight};
  border-top: 1px solid ${PROVIDENCE.gold}22;
`;

const FooterItem = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${PROVIDENCE.parchmentMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const StatusDot = styled.span<{ $status: 'live' | 'beta' }>`
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  margin-right: 6px;
  background: ${({ $status }) =>
    $status === 'live' ? '#2ecc71' : PROVIDENCE.gold};
  animation: pulse 2s ease-in-out infinite;

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.4; }
  }
`;

export function Providence({ id }: ProvidenceProps) {
  const [currentView, setCurrentView] = useState<ProvidenceView>('exchange');
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);

  const handleNavigate = useCallback((view: string) => {
    // Clear selected listing when navigating to a different view
    setSelectedListingId(null);
    setCurrentView(view as ProvidenceView);
  }, []);

  const handleSelectListing = useCallback((listingId: string) => {
    setSelectedListingId(listingId);
    setCurrentView('listing-detail');
  }, []);

  const handleBackFromDetail = useCallback(() => {
    setSelectedListingId(null);
    setCurrentView('exchange');
  }, []);

  const handleViewSellerProfile = useCallback((nodeId: string) => {
    // For now, navigate to sentinel view
    // In the future, this could open a dedicated node profile view
    console.log('View seller profile:', nodeId);
    setCurrentView('sentinel');
  }, []);

  const renderContent = () => {
    // If viewing listing detail, render that regardless of currentView
    if (currentView === 'listing-detail' && selectedListingId) {
      return (
        <ListingDetail
          listingId={selectedListingId}
          onBack={handleBackFromDetail}
          onViewSellerProfile={handleViewSellerProfile}
        />
      );
    }

    switch (currentView) {
      case 'exchange':
        return (
          <Exchange
            onNavigate={handleNavigate}
            onSelectListing={handleSelectListing}
          />
        );
      case 'wardroom':
        return (
          <PlaceholderSection>
            <PlaceholderIcon>{'>'}</PlaceholderIcon>
            <PlaceholderTitle>Wardroom</PlaceholderTitle>
            <PlaceholderText>
              Browse verified security services and protection covenants.
              Smart contract audits, monitoring, insurance, and certification
              from trusted providers in the Commonwealth.
            </PlaceholderText>
          </PlaceholderSection>
        );
      case 'sentinel':
        return (
          <PlaceholderSection>
            <PlaceholderIcon>{'>'}</PlaceholderIcon>
            <PlaceholderTitle>Sentinel Watch</PlaceholderTitle>
            <PlaceholderText>
              Connect with independent security researchers and auditors.
              View credentials, track records, and availability.
              Commission custom security assessments.
            </PlaceholderText>
          </PlaceholderSection>
        );
      case 'ledger':
        return (
          <PlaceholderSection>
            <PlaceholderIcon>{'>'}</PlaceholderIcon>
            <PlaceholderTitle>The Ledger</PlaceholderTitle>
            <PlaceholderText>
              Immutable record of all covenants, audits, and claims.
              Verify security attestations and review the full history
              of protection in the Commonwealth.
            </PlaceholderText>
          </PlaceholderSection>
        );
      default:
        return (
          <Exchange
            onNavigate={handleNavigate}
            onSelectListing={handleSelectListing}
          />
        );
    }
  };

  // Determine which nav item is active
  const getActiveNavView = (): ProvidenceView => {
    if (currentView === 'listing-detail') return 'exchange';
    return currentView;
  };

  return (
    <Container>
      <Header>
        <Logo>
          <LogoShield>{'>'}</LogoShield>
          <LogoText>
            <LogoTitle>Providence</LogoTitle>
            <LogoSubtitle>Security Commonwealth</LogoSubtitle>
          </LogoText>
        </Logo>
        <HeaderRight>
          <HeaderStat>
            <StatValue>$12.4M</StatValue>
            <StatLabel>Protected</StatLabel>
          </HeaderStat>
          <HeaderStat>
            <StatValue>147</StatValue>
            <StatLabel>Covenants</StatLabel>
          </HeaderStat>
        </HeaderRight>
      </Header>

      <MainContent>
        <Sidebar>
          <SidebarSection>
            <SidebarTitle>Navigate</SidebarTitle>
            <NavItem
              $active={getActiveNavView() === 'exchange'}
              onClick={() => handleNavigate('exchange')}
            >
              <NavIcon>{'>'}</NavIcon>
              Exchange
            </NavItem>
            <NavItem
              $active={getActiveNavView() === 'wardroom'}
              onClick={() => handleNavigate('wardroom')}
            >
              <NavIcon>{'>'}</NavIcon>
              Wardroom
              <NavBadge>23</NavBadge>
            </NavItem>
            <NavItem
              $active={getActiveNavView() === 'sentinel'}
              onClick={() => handleNavigate('sentinel')}
            >
              <NavIcon>{'>'}</NavIcon>
              Sentinel Watch
              <NavBadge>89</NavBadge>
            </NavItem>
            <NavItem
              $active={getActiveNavView() === 'ledger'}
              onClick={() => handleNavigate('ledger')}
            >
              <NavIcon>{'>'}</NavIcon>
              Ledger
            </NavItem>
          </SidebarSection>

          <SidebarSection>
            <SidebarTitle>Your Activity</SidebarTitle>
            <NavItem>
              <NavIcon>{'>'}</NavIcon>
              My Covenants
              <NavBadge>0</NavBadge>
            </NavItem>
            <NavItem>
              <NavIcon>{'>'}</NavIcon>
              Pending Claims
            </NavItem>
          </SidebarSection>

          <SidebarFooter>
            <FooterLink>
              <span>{'>'}</span>
              Documentation
            </FooterLink>
            <FooterLink>
              <span>{'>'}</span>
              Settings
            </FooterLink>
          </SidebarFooter>
        </Sidebar>

        <MainArea key={`${currentView}-${selectedListingId || 'none'}`}>
          {renderContent()}
        </MainArea>
      </MainContent>

      <Footer>
        <FooterItem>
          <StatusDot $status="beta" />
          BETA
        </FooterItem>
        <FooterItem>{'>'} PROVIDENCE v0.1.0</FooterItem>
        <FooterItem>INSTANCE: PRV-{id.slice(0, 4).toUpperCase()}</FooterItem>
      </Footer>
    </Container>
  );
}
