'use client';

import styled, { keyframes } from 'styled-components';
import type { ProvidenceListing } from './types';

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
  emerald: '#2ecc71',
  emeraldDim: '#27ae60',
} as const;

const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
`;

const Card = styled.article`
  background: linear-gradient(135deg, ${PROVIDENCE.navyLight} 0%, ${PROVIDENCE.navy} 100%);
  border: 1px solid ${PROVIDENCE.gold}22;
  border-radius: 4px;
  padding: 20px;
  cursor: pointer;
  transition: all 0.2s ease;
  position: relative;
  overflow: hidden;
  animation: ${fadeIn} 0.3s ease-out;
  animation-fill-mode: backwards;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 2px;
    background: linear-gradient(90deg, transparent, ${PROVIDENCE.gold}66, transparent);
    opacity: 0;
    transition: opacity 0.2s ease;
  }

  &:hover {
    border-color: ${PROVIDENCE.gold}55;
    transform: translateY(-2px);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);

    &::before {
      opacity: 1;
    }
  }
`;

const CardHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 12px;
  gap: 12px;
`;

const TitleSection = styled.div`
  flex: 1;
  min-width: 0;
`;

const Title = styled.h3`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 15px;
  font-weight: 600;
  color: ${PROVIDENCE.parchment};
  margin: 0 0 6px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const NodeInfo = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  color: ${PROVIDENCE.parchmentMuted};
  display: flex;
  align-items: center;
  gap: 6px;
`;

const VerifiedBadge = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  background: ${PROVIDENCE.emerald}22;
  border: 1px solid ${PROVIDENCE.emerald}55;
  border-radius: 50%;
  color: ${PROVIDENCE.emerald};
  font-size: 10px;
`;

const ServiceBadge = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 4px 8px;
  background: ${PROVIDENCE.gold}15;
  border: 1px solid ${PROVIDENCE.gold}33;
  border-radius: 2px;
  color: ${PROVIDENCE.gold};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  white-space: nowrap;
  flex-shrink: 0;
`;

const Description = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  color: ${PROVIDENCE.parchmentDim};
  margin: 0 0 16px;
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
`;

const CardFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-top: 12px;
  border-top: 1px solid ${PROVIDENCE.gold}15;
`;

const PriceSection = styled.div`
  display: flex;
  flex-direction: column;
`;

const Price = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 18px;
  font-weight: 700;
  color: ${PROVIDENCE.gold};
`;

const PricingModel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${PROVIDENCE.parchmentMuted};
  text-transform: uppercase;
`;

const RatingSection = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const Stars = styled.div`
  display: flex;
  gap: 2px;
`;

const Star = styled.span<{ $filled: boolean }>`
  color: ${({ $filled }) => ($filled ? PROVIDENCE.gold : PROVIDENCE.navyMid)};
  font-size: 12px;
`;

const ReviewCount = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${PROVIDENCE.parchmentMuted};
`;

const TagsRow = styled.div`
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 12px;
`;

const Tag = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 2px 6px;
  background: ${PROVIDENCE.navyMid};
  border-radius: 2px;
  color: ${PROVIDENCE.parchmentMuted};
`;

const MetaRow = styled.div`
  display: flex;
  gap: 12px;
  margin-bottom: 8px;
`;

const MetaItem = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${PROVIDENCE.parchmentMuted};
  display: flex;
  align-items: center;
  gap: 4px;
`;

interface ListingCardProps {
  listing: ProvidenceListing;
  onClick?: (listing: ProvidenceListing) => void;
  style?: React.CSSProperties;
}

// Format price with currency
function formatPrice(amount: number, currency: string): string {
  // Price is in whole units (dollars)
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

// Format service type for display
function formatServiceType(serviceType: string): string {
  return serviceType.replace(/_/g, ' ');
}

// Format pricing model for display
function formatPricingModel(model: string): string {
  const labels: Record<string, string> = {
    hourly: 'per hour',
    fixed: 'fixed price',
    subscription: 'per month',
    per_asset: 'per asset',
  };
  return labels[model] || model;
}

// Render star rating
function renderStars(rating: number | null) {
  const stars = [];
  const roundedRating = rating ? Math.round(rating) : 0;
  for (let i = 1; i <= 5; i++) {
    stars.push(
      <Star key={i} $filled={i <= roundedRating}>
        &#9733;
      </Star>
    );
  }
  return stars;
}

export function ListingCard({ listing, onClick, style }: ListingCardProps) {
  const handleClick = () => {
    onClick?.(listing);
  };

  return (
    <Card onClick={handleClick} style={style}>
      <CardHeader>
        <TitleSection>
          <Title title={listing.title}>{listing.title}</Title>
          <NodeInfo>
            Node {listing.node_id.slice(0, 8)}
            {listing.is_verified && (
              <VerifiedBadge title="Verified Listing">&#10003;</VerifiedBadge>
            )}
          </NodeInfo>
        </TitleSection>
        <ServiceBadge>{formatServiceType(listing.service_type)}</ServiceBadge>
      </CardHeader>

      <Description>{listing.description}</Description>

      <MetaRow>
        {listing.delivery_time_hours && (
          <MetaItem>
            &#9201; {listing.delivery_time_hours}h delivery
          </MetaItem>
        )}
        {listing.jobs_completed > 0 && (
          <MetaItem>
            &#10003; {listing.jobs_completed} completed
          </MetaItem>
        )}
      </MetaRow>

      {listing.tags.length > 0 && (
        <TagsRow>
          {listing.tags.slice(0, 3).map((tag) => (
            <Tag key={tag}>{tag}</Tag>
          ))}
          {listing.tags.length > 3 && (
            <Tag>+{listing.tags.length - 3}</Tag>
          )}
        </TagsRow>
      )}

      <CardFooter>
        <PriceSection>
          <Price>{formatPrice(listing.price_amount, listing.price_currency)}</Price>
          <PricingModel>{formatPricingModel(listing.pricing_model)}</PricingModel>
        </PriceSection>
        <RatingSection>
          <Stars>{renderStars(listing.average_rating)}</Stars>
          {listing.jobs_completed > 0 && (
            <ReviewCount>({listing.jobs_completed})</ReviewCount>
          )}
        </RatingSection>
      </CardFooter>
    </Card>
  );
}
