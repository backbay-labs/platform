'use client';

import styled, { keyframes } from 'styled-components';
import { ListingCard } from './ListingCard';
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
} as const;

const shimmer = keyframes`
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
`;

const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 20px;
  animation: ${fadeIn} 0.3s ease-out;
`;

const SkeletonCard = styled.div`
  background: ${PROVIDENCE.navyLight};
  border: 1px solid ${PROVIDENCE.gold}15;
  border-radius: 4px;
  padding: 20px;
  height: 200px;
`;

const SkeletonLine = styled.div<{ $width?: string; $height?: string }>`
  width: ${({ $width }) => $width || '100%'};
  height: ${({ $height }) => $height || '14px'};
  background: linear-gradient(
    90deg,
    ${PROVIDENCE.navyMid} 25%,
    ${PROVIDENCE.navy} 50%,
    ${PROVIDENCE.navyMid} 75%
  );
  background-size: 200% 100%;
  animation: ${shimmer} 1.5s infinite;
  border-radius: 2px;
  margin-bottom: 12px;
`;

const SkeletonHeader = styled.div`
  display: flex;
  justify-content: space-between;
  margin-bottom: 16px;
`;

const SkeletonFooter = styled.div`
  display: flex;
  justify-content: space-between;
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid ${PROVIDENCE.gold}15;
`;

const EmptyState = styled.div`
  grid-column: 1 / -1;
  text-align: center;
  padding: 60px 20px;
  animation: ${fadeIn} 0.3s ease-out;
`;

const EmptyIcon = styled.div`
  font-size: 48px;
  margin-bottom: 16px;
  opacity: 0.5;
`;

const EmptyTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 18px;
  font-weight: 600;
  color: ${PROVIDENCE.parchment};
  margin: 0 0 8px;
`;

const EmptyText = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: ${PROVIDENCE.parchmentMuted};
  margin: 0;
  max-width: 300px;
  margin: 0 auto;
  line-height: 1.5;
`;

const ErrorState = styled.div`
  grid-column: 1 / -1;
  text-align: center;
  padding: 40px 20px;
  background: rgba(220, 20, 60, 0.1);
  border: 1px solid rgba(220, 20, 60, 0.3);
  border-radius: 4px;
`;

const ErrorTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 16px;
  font-weight: 600;
  color: #dc143c;
  margin: 0 0 8px;
`;

const ErrorText = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: ${PROVIDENCE.parchmentDim};
  margin: 0;
`;

const RetryButton = styled.button`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  padding: 8px 16px;
  margin-top: 16px;
  background: transparent;
  border: 1px solid ${PROVIDENCE.gold}55;
  border-radius: 2px;
  color: ${PROVIDENCE.gold};
  cursor: pointer;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  transition: all 0.15s ease;

  &:hover {
    background: ${PROVIDENCE.gold}15;
    border-color: ${PROVIDENCE.gold};
  }
`;

const ResultsCount = styled.div`
  grid-column: 1 / -1;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${PROVIDENCE.parchmentMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding-bottom: 8px;
  border-bottom: 1px solid ${PROVIDENCE.gold}15;
  margin-bottom: 12px;
`;

const NoRating = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${PROVIDENCE.parchmentMuted};
  font-style: italic;
`;

interface ListingsGridProps {
  listings: ProvidenceListing[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onListingClick?: (listing: ProvidenceListing) => void;
}

function SkeletonLoader() {
  return (
    <>
      {Array.from({ length: 6 }).map((_, i) => (
        <SkeletonCard key={i}>
          <SkeletonHeader>
            <div style={{ flex: 1 }}>
              <SkeletonLine $width="70%" $height="16px" />
              <SkeletonLine $width="40%" $height="12px" />
            </div>
            <SkeletonLine $width="60px" $height="20px" />
          </SkeletonHeader>
          <SkeletonLine $width="100%" />
          <SkeletonLine $width="85%" />
          <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
            <SkeletonLine $width="50px" $height="18px" />
            <SkeletonLine $width="50px" $height="18px" />
          </div>
          <SkeletonFooter>
            <SkeletonLine $width="80px" $height="20px" />
            <SkeletonLine $width="100px" $height="14px" />
          </SkeletonFooter>
        </SkeletonCard>
      ))}
    </>
  );
}

export function ListingsGrid({
  listings,
  loading = false,
  error = null,
  onRetry,
  onListingClick,
}: ListingsGridProps) {
  if (error) {
    return (
      <Grid>
        <ErrorState>
          <ErrorTitle>Failed to Load Listings</ErrorTitle>
          <ErrorText>{error}</ErrorText>
          {onRetry && (
            <RetryButton onClick={onRetry}>Try Again</RetryButton>
          )}
        </ErrorState>
      </Grid>
    );
  }

  if (loading) {
    return (
      <Grid>
        <SkeletonLoader />
      </Grid>
    );
  }

  if (listings.length === 0) {
    return (
      <Grid>
        <EmptyState>
          <EmptyIcon>◈</EmptyIcon>
          <EmptyTitle>No Listings Found</EmptyTitle>
          <EmptyText>
            No services match your current filters. Try adjusting your search criteria or browse all available listings.
          </EmptyText>
        </EmptyState>
      </Grid>
    );
  }

  return (
    <Grid>
      <ResultsCount>
        {listings.length} listing{listings.length !== 1 ? 's' : ''} found
      </ResultsCount>
      {listings.map((listing, index) => (
        <ListingCard
          key={listing.id}
          listing={listing}
          onClick={onListingClick}
          style={{ animationDelay: `${index * 0.05}s` }}
        />
      ))}
    </Grid>
  );
}
