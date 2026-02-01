'use client';

import { useMemo } from 'react';
import styled from 'styled-components';
import { getInterceptById } from '@/content/intercepts';

// ============================================================================
// Styled Components - Gothic Document Style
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

const InterceptId = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.gold};
  letter-spacing: 0.1em;
`;

const Classification = styled.span<{ $type?: string }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  padding: 3px 8px;
  border-radius: 2px;

  ${({ $type, theme }) => {
    switch ($type) {
      case 'ALERT':
        return `
          background: rgba(180, 60, 60, 0.2);
          border: 1px solid rgba(180, 60, 60, 0.4);
          color: #e07070;
        `;
      case 'UPDATE':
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

const Headline = styled.h1`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0;
  line-height: 1.4;
`;

const MetaRow = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  margin-top: 8px;
`;

const MetaItem = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ContentArea = styled.div`
  flex: 1;
  padding: 20px;
  overflow-y: auto;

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

const ContentBlock = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  line-height: 1.8;
  white-space: pre-wrap;

  /* Redaction styling */
  & .redacted {
    background: ${({ theme }) => theme.colors.textDim};
    color: ${({ theme }) => theme.colors.textDim};
    user-select: none;
  }
`;

const Divider = styled.div`
  height: 1px;
  background: linear-gradient(
    90deg,
    transparent,
    ${({ theme }) => theme.colors.borderMid},
    transparent
  );
  margin: 16px 0;
`;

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

const NoContent = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

// ============================================================================
// Component
// ============================================================================

interface BriefProps {
  id: string;
  interceptId?: string;
}

export function Brief({ interceptId }: BriefProps) {
  // Get intercept data from the passed ID
  const intercept = useMemo(() => {
    if (interceptId) {
      return getInterceptById(interceptId);
    }
    return null;
  }, [interceptId]);

  // Generate timestamp
  const timestamp = useMemo(() => {
    const now = new Date();
    return now.toISOString().replace('T', ' ').slice(0, 19);
  }, []);

  if (!intercept) {
    return (
      <Container>
        <NoContent>No intercept data available</NoContent>
      </Container>
    );
  }

  // Format content with redactions
  const formatContent = (content: string) => {
    // Replace ████████ patterns with styled redactions
    return content.split(/(████+)/).map((part, i) => {
      if (/^████+$/.test(part)) {
        return <span key={i} className="redacted">{part}</span>;
      }
      return part;
    });
  };

  return (
    <Container>
      <Header>
        <HeaderTop>
          <InterceptId>{intercept.id}</InterceptId>
          {intercept.tag && <Classification $type={intercept.tag}>{intercept.tag}</Classification>}
        </HeaderTop>
        <Headline>{intercept.headline}</Headline>
        <MetaRow>
          {intercept.meta?.channel && <MetaItem>{intercept.meta.channel}</MetaItem>}
          {intercept.meta?.confidence && (
            <MetaItem>conf: {(intercept.meta.confidence * 100).toFixed(0)}%</MetaItem>
          )}
        </MetaRow>
      </Header>

      <ContentArea>
        {intercept.briefContent ? (
          <ContentBlock>{formatContent(intercept.briefContent)}</ContentBlock>
        ) : (
          <ContentBlock>
            {intercept.headline}
            {intercept.subline && (
              <>
                {'\n\n'}
                {intercept.subline}
              </>
            )}
            <Divider />
            <MetaItem>No additional details available.</MetaItem>
          </ContentBlock>
        )}
      </ContentArea>

      <Footer>
        <FooterItem>{timestamp}</FooterItem>
        <FooterItem>INTERCEPT BRIEF</FooterItem>
        <FooterItem>LEVEL III</FooterItem>
      </Footer>
    </Container>
  );
}
