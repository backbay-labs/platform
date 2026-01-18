'use client';

import { useState, useEffect, useCallback } from 'react';
import styled, { keyframes } from 'styled-components';
import { EvidencePanel } from './EvidencePanel';
import { SellerCard } from './SellerCard';
import type { ProvidenceListing, AegisNode, ServiceType, PricingModel } from './types';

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
  success: '#2ecc71',
  successGlow: '#2ecc7133',
} as const;

// Animations
const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
`;

const slideIn = keyframes`
  from { opacity: 0; transform: translateX(-12px); }
  to { opacity: 1; transform: translateX(0); }
`;

// Layout
const Container = styled.div`
  padding: 24px 32px;
  animation: ${fadeIn} 0.3s ease-out;
`;

const BackButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: ${PROVIDENCE.parchmentMuted};
  background: transparent;
  border: 1px solid ${PROVIDENCE.gold}33;
  border-radius: 3px;
  cursor: pointer;
  transition: all 0.15s ease;
  margin-bottom: 24px;

  &:hover {
    color: ${PROVIDENCE.gold};
    border-color: ${PROVIDENCE.gold}66;
    background: ${PROVIDENCE.gold}11;
  }
`;

const BackIcon = styled.span`
  font-size: 12px;
`;

const ContentGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 320px;
  gap: 24px;
`;

const MainColumn = styled.div`
  display: flex;
  flex-direction: column;
  gap: 20px;
  animation: ${slideIn} 0.4s ease-out;
`;

const SideColumn = styled.aside`
  display: flex;
  flex-direction: column;
  gap: 20px;
  animation: ${slideIn} 0.4s ease-out 0.1s backwards;
`;

// Header Section
const HeaderSection = styled.div`
  background: linear-gradient(135deg, ${PROVIDENCE.navyLight} 0%, ${PROVIDENCE.navyMid} 100%);
  border: 1px solid ${PROVIDENCE.gold}22;
  border-radius: 4px;
  padding: 24px;
  position: relative;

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

const HeaderTop = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 16px;
`;

const TitleArea = styled.div`
  flex: 1;
`;

const Title = styled.h1`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 24px;
  font-weight: 700;
  color: ${PROVIDENCE.parchment};
  margin: 0 0 8px;
  letter-spacing: 0.02em;
`;

const SellerLink = styled.button`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: ${PROVIDENCE.gold};
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  transition: color 0.15s ease;

  &:hover {
    color: ${PROVIDENCE.parchment};
    text-decoration: underline;
  }
`;

const VerifiedBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: ${PROVIDENCE.success};
  background: ${PROVIDENCE.successGlow};
  border: 1px solid ${PROVIDENCE.success}44;
  border-radius: 2px;
`;

const UnverifiedBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: ${PROVIDENCE.parchmentMuted};
  background: ${PROVIDENCE.navy}88;
  border: 1px solid ${PROVIDENCE.parchmentMuted}33;
  border-radius: 2px;
`;

const ServiceTypeBadge = styled.span`
  display: inline-block;
  padding: 4px 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: ${PROVIDENCE.gold};
  background: ${PROVIDENCE.gold}15;
  border: 1px solid ${PROVIDENCE.gold}33;
  border-radius: 2px;
  margin-top: 12px;
`;

// Price Section
const PriceSection = styled.div`
  background: ${PROVIDENCE.navyLight};
  border: 1px solid ${PROVIDENCE.gold}22;
  border-radius: 4px;
  padding: 20px;
`;

const PriceLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: ${PROVIDENCE.parchmentMuted};
  margin-bottom: 8px;
`;

const PriceValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 32px;
  font-weight: 700;
  color: ${PROVIDENCE.gold};
  margin-bottom: 4px;
`;

const PricingModelLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  color: ${PROVIDENCE.parchmentDim};
`;

const PurchaseButton = styled.button`
  width: 100%;
  padding: 14px 24px;
  margin-top: 16px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${PROVIDENCE.navy};
  background: linear-gradient(135deg, ${PROVIDENCE.gold} 0%, ${PROVIDENCE.goldDim} 100%);
  border: none;
  border-radius: 3px;
  cursor: pointer;
  transition: all 0.2s ease;
  box-shadow: 0 4px 12px ${PROVIDENCE.goldGlow};

  &:hover {
    transform: translateY(-1px);
    box-shadow: 0 6px 20px ${PROVIDENCE.gold}44;
  }

  &:active {
    transform: translateY(0);
  }
`;

// Description Section
const Section = styled.div`
  background: ${PROVIDENCE.navyLight};
  border: 1px solid ${PROVIDENCE.gold}11;
  border-radius: 4px;
  padding: 20px;
`;

const SectionTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${PROVIDENCE.gold};
  margin: 0 0 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid ${PROVIDENCE.gold}22;
`;

const Description = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 14px;
  line-height: 1.7;
  color: ${PROVIDENCE.parchmentDim};
  margin: 0;
  white-space: pre-wrap;
`;

// Service Details
const DetailGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 16px;
`;

const DetailItem = styled.div``;

const DetailLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: ${PROVIDENCE.parchmentMuted};
  margin-bottom: 6px;
`;

const DetailValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 14px;
  color: ${PROVIDENCE.parchment};
`;

const DeliverablesList = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
`;

const DeliverableItem = styled.li`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: ${PROVIDENCE.parchmentDim};
  padding: 8px 0;
  border-bottom: 1px solid ${PROVIDENCE.gold}11;
  display: flex;
  align-items: center;
  gap: 10px;

  &:last-child {
    border-bottom: none;
  }

  &::before {
    content: '>';
    color: ${PROVIDENCE.gold};
    font-family: ${({ theme }) => theme.fonts.mono};
    font-size: 10px;
  }
`;

// Tags
const TagsSection = styled.div`
  background: ${PROVIDENCE.navyLight};
  border: 1px solid ${PROVIDENCE.gold}11;
  border-radius: 4px;
  padding: 20px;
`;

const TagGroup = styled.div`
  margin-bottom: 16px;

  &:last-child {
    margin-bottom: 0;
  }
`;

const TagGroupLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: ${PROVIDENCE.parchmentMuted};
  margin-bottom: 10px;
`;

const TagList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const Tag = styled.span`
  display: inline-block;
  padding: 5px 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${PROVIDENCE.parchment};
  background: ${PROVIDENCE.navy};
  border: 1px solid ${PROVIDENCE.gold}33;
  border-radius: 2px;
`;

// Loading state
const LoadingContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 60px 40px;
  text-align: center;
`;

const LoadingIcon = styled.div`
  font-size: 32px;
  margin-bottom: 16px;
  animation: pulse 1.5s ease-in-out infinite;

  @keyframes pulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: 0.5; transform: scale(0.95); }
  }
`;

const LoadingText = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  color: ${PROVIDENCE.parchmentMuted};
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

// Helper functions
function formatPrice(amount: number, currency: string): string {
  if (currency === 'USD' || currency === 'usd') {
    return `$${amount.toLocaleString()}`;
  }
  return `${amount.toLocaleString()} ${currency.toUpperCase()}`;
}

function formatPricingModel(model: PricingModel): string {
  const labels: Record<PricingModel, string> = {
    hourly: 'per hour',
    fixed: 'fixed price',
    subscription: 'per month',
    per_asset: 'per asset',
  };
  return labels[model] || model;
}

function formatServiceType(type: ServiceType): string {
  const labels: Record<ServiceType, string> = {
    audit: 'Security Audit',
    monitoring: 'Monitoring',
    threat_detection: 'Threat Detection',
    incident_response: 'Incident Response',
    compliance: 'Compliance',
    penetration_testing: 'Penetration Testing',
    bug_bounty: 'Bug Bounty',
  };
  return labels[type] || type;
}

function formatDeliveryTime(hours: number | null): string {
  if (hours === null) return 'Varies';
  if (hours < 24) return `${hours} hours`;
  const days = Math.round(hours / 24);
  return days === 1 ? '1 day' : `${days} days`;
}

interface ListingDetailProps {
  listingId: string;
  onBack: () => void;
  onViewSellerProfile?: (nodeId: string) => void;
}

export function ListingDetail({ listingId, onBack, onViewSellerProfile }: ListingDetailProps) {
  const [listing, setListing] = useState<ProvidenceListing | null>(null);
  const [seller, setSeller] = useState<AegisNode | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchData() {
      setLoading(true);
      setError(null);

      try {
        // Fetch listing details
        const listingRes = await fetch(`/api/v1/providence/listings/${listingId}`);
        if (!listingRes.ok) {
          throw new Error('Failed to fetch listing');
        }
        const listingData = await listingRes.json();
        const fetchedListing = listingData.data as ProvidenceListing;
        setListing(fetchedListing);

        // Fetch seller/node info
        if (fetchedListing.node_id) {
          const nodeRes = await fetch(`/api/v1/providence/nodes/${fetchedListing.node_id}`);
          if (nodeRes.ok) {
            const nodeData = await nodeRes.json();
            setSeller(nodeData.data as AegisNode);
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'An error occurred');
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, [listingId]);

  const handleViewSellerProfile = useCallback(() => {
    if (listing?.node_id && onViewSellerProfile) {
      onViewSellerProfile(listing.node_id);
    }
  }, [listing, onViewSellerProfile]);

  if (loading) {
    return (
      <Container>
        <BackButton onClick={onBack}>
          <BackIcon>{'<'}</BackIcon>
          Back to Exchange
        </BackButton>
        <LoadingContainer>
          <LoadingIcon>{'>'}_</LoadingIcon>
          <LoadingText>Loading listing...</LoadingText>
        </LoadingContainer>
      </Container>
    );
  }

  if (error || !listing) {
    return (
      <Container>
        <BackButton onClick={onBack}>
          <BackIcon>{'<'}</BackIcon>
          Back to Exchange
        </BackButton>
        <LoadingContainer>
          <LoadingIcon>!</LoadingIcon>
          <LoadingText>{error || 'Listing not found'}</LoadingText>
        </LoadingContainer>
      </Container>
    );
  }

  return (
    <Container>
      <BackButton onClick={onBack}>
        <BackIcon>{'<'}</BackIcon>
        Back to Exchange
      </BackButton>

      <ContentGrid>
        <MainColumn>
          <HeaderSection>
            <HeaderTop>
              <TitleArea>
                <Title>{listing.title}</Title>
                <SellerLink onClick={handleViewSellerProfile}>
                  by {seller?.name || `Node ${listing.node_id?.slice(0, 8)}...`}
                </SellerLink>
              </TitleArea>
              {listing.is_verified ? (
                <VerifiedBadge>
                  <span>{'>'}</span>
                  Verified
                </VerifiedBadge>
              ) : (
                <UnverifiedBadge>Unverified</UnverifiedBadge>
              )}
            </HeaderTop>
            <ServiceTypeBadge>{formatServiceType(listing.service_type)}</ServiceTypeBadge>
          </HeaderSection>

          <Section>
            <SectionTitle>Description</SectionTitle>
            <Description>{listing.description}</Description>
          </Section>

          <Section>
            <SectionTitle>Service Details</SectionTitle>
            <DetailGrid>
              {listing.scope && (
                <DetailItem>
                  <DetailLabel>Scope</DetailLabel>
                  <DetailValue>{listing.scope}</DetailValue>
                </DetailItem>
              )}
              <DetailItem>
                <DetailLabel>Delivery Time</DetailLabel>
                <DetailValue>{formatDeliveryTime(listing.delivery_time_hours)}</DetailValue>
              </DetailItem>
              <DetailItem>
                <DetailLabel>Jobs Completed</DetailLabel>
                <DetailValue>{listing.jobs_completed}</DetailValue>
              </DetailItem>
              {listing.average_rating !== null && (
                <DetailItem>
                  <DetailLabel>Average Rating</DetailLabel>
                  <DetailValue>{listing.average_rating.toFixed(1)} / 5.0</DetailValue>
                </DetailItem>
              )}
            </DetailGrid>

            {listing.deliverables.length > 0 && (
              <>
                <DetailLabel style={{ marginTop: 20 }}>Deliverables</DetailLabel>
                <DeliverablesList>
                  {listing.deliverables.map((item, index) => (
                    <DeliverableItem key={index}>{item}</DeliverableItem>
                  ))}
                </DeliverablesList>
              </>
            )}
          </Section>

          {(listing.supported_chains.length > 0 || listing.supported_asset_types.length > 0) && (
            <TagsSection>
              <SectionTitle>Supported</SectionTitle>
              {listing.supported_chains.length > 0 && (
                <TagGroup>
                  <TagGroupLabel>Chains</TagGroupLabel>
                  <TagList>
                    {listing.supported_chains.map((chain) => (
                      <Tag key={chain}>{chain}</Tag>
                    ))}
                  </TagList>
                </TagGroup>
              )}
              {listing.supported_asset_types.length > 0 && (
                <TagGroup>
                  <TagGroupLabel>Asset Types</TagGroupLabel>
                  <TagList>
                    {listing.supported_asset_types.map((assetType) => (
                      <Tag key={assetType}>{assetType}</Tag>
                    ))}
                  </TagList>
                </TagGroup>
              )}
            </TagsSection>
          )}
        </MainColumn>

        <SideColumn>
          <PriceSection>
            <PriceLabel>Price</PriceLabel>
            <PriceValue>{formatPrice(listing.price_amount, listing.price_currency)}</PriceValue>
            <PricingModelLabel>{formatPricingModel(listing.pricing_model)}</PricingModelLabel>
            <PurchaseButton>Purchase Service</PurchaseButton>
          </PriceSection>

          <EvidencePanel
            isVerified={listing.is_verified}
            receiptHash={listing.receipt_hash}
            artifactHash={listing.artifact_hash}
            signerNodeId={listing.signer_node_id}
            signedAt={listing.signed_at}
          />

          {seller && (
            <SellerCard
              node={seller}
              onViewProfile={handleViewSellerProfile}
            />
          )}
        </SideColumn>
      </ContentGrid>
    </Container>
  );
}
