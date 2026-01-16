'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import styled from 'styled-components';
import { DossierSidebar } from './DossierSidebar';
import { getDossier } from './dossierData';

const Container = styled.div`
  display: flex;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgBase};
  overflow: hidden;
`;

const MainContent = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
`;

const Header = styled.header`
  padding: 20px 24px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  background: ${({ theme }) => theme.colors.bgBase};
`;

const HeaderLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
`;

const Icon = styled.span`
  font-size: 32px;
  line-height: 1;
  color: ${({ theme }) => theme.colors.gold};
`;

const HeaderText = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const Title = styled.h1`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xl};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0;
`;

const Tagline = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
  margin: 0;
`;

const Badge = styled.span<{ $level: string }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  padding: 6px 10px;
  border-radius: 2px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  white-space: nowrap;

  ${({ $level, theme }) => {
    switch ($level) {
      case 'LEVEL-IV':
        return `
          background: rgba(180, 60, 60, 0.2);
          border: 1px solid rgba(180, 60, 60, 0.5);
          color: #e07070;
        `;
      case 'LEVEL-III':
        return `
          background: ${theme.colors.goldGlow};
          border: 1px solid ${theme.colors.goldDim};
          color: ${theme.colors.gold};
        `;
      case 'LEVEL-II':
        return `
          background: ${theme.colors.steelGlow};
          border: 1px solid ${theme.colors.steel};
          color: ${theme.colors.steelBright};
        `;
      default:
        return `
          background: ${theme.colors.bgRaised};
          border: 1px solid ${theme.colors.borderMid};
          color: ${theme.colors.textBase};
        `;
    }
  }}
`;

const ContentArea = styled.div`
  flex: 1;
  overflow-y: auto;
  scroll-behavior: smooth;
`;

const Section = styled.section`
  padding: 24px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};

  &:last-child {
    border-bottom: none;
  }
`;

const SectionTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
  margin: 0 0 16px 0;
  padding-bottom: 8px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const SectionContent = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme }) => theme.colors.textBase};
  line-height: 1.7;
  white-space: pre-wrap;

  p {
    margin: 0 0 12px 0;

    &:last-child {
      margin-bottom: 0;
    }
  }
`;

const Footer = styled.footer`
  padding: 12px 24px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: ${({ theme }) => theme.colors.bgVoid};
`;

const FooterItem = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const FooterCenter = styled.div`
  display: flex;
  gap: 24px;
`;

interface DossierProps {
  id: string;
  documentId?: string;
}

export function Dossier({ documentId = 'origin' }: DossierProps) {
  const dossier = getDossier(documentId);
  const [activeSection, setActiveSection] = useState(dossier.sections[0]?.id || '');
  const contentRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Map<string, HTMLElement>>(new Map());

  // Generate document ID
  const docCode = `DOC-${String(Math.random()).slice(2, 6).toUpperCase()}-${documentId.slice(0, 3).toUpperCase()}`;
  const dateStr = new Date().toISOString().split('T')[0].replace(/-/g, '.');

  const handleSectionClick = useCallback((sectionId: string) => {
    const element = sectionRefs.current.get(sectionId);
    if (element && contentRef.current) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setActiveSection(sectionId);
    }
  }, []);

  // Track scroll position to update active section
  useEffect(() => {
    const content = contentRef.current;
    if (!content) return;

    const handleScroll = () => {
      const scrollTop = content.scrollTop;
      const viewportHeight = content.clientHeight;

      // Find the section that's most visible
      let currentSection = dossier.sections[0]?.id || '';

      for (const section of dossier.sections) {
        const element = sectionRefs.current.get(section.id);
        if (element) {
          const rect = element.getBoundingClientRect();
          const containerRect = content.getBoundingClientRect();
          const relativeTop = rect.top - containerRect.top;

          // If section top is above the middle of viewport, it's the current one
          if (relativeTop < viewportHeight / 3) {
            currentSection = section.id;
          }
        }
      }

      setActiveSection(currentSection);
    };

    content.addEventListener('scroll', handleScroll);
    return () => content.removeEventListener('scroll', handleScroll);
  }, [dossier.sections]);

  const setSectionRef = useCallback((id: string, el: HTMLElement | null) => {
    if (el) {
      sectionRefs.current.set(id, el);
    } else {
      sectionRefs.current.delete(id);
    }
  }, []);

  return (
    <Container>
      <DossierSidebar
        sections={dossier.sections}
        activeSection={activeSection}
        onSectionClick={handleSectionClick}
        documentId={documentId}
      />

      <MainContent>
        <Header>
          <HeaderLeft>
            <Icon>{dossier.icon}</Icon>
            <HeaderText>
              <Title>{dossier.title}</Title>
              <Tagline>{dossier.tagline}</Tagline>
            </HeaderText>
          </HeaderLeft>
          <Badge $level={dossier.classification}>{dossier.classification}</Badge>
        </Header>

        <ContentArea ref={contentRef}>
          {dossier.sections.map((section) => (
            <Section
              key={section.id}
              id={section.id}
              ref={(el) => setSectionRef(section.id, el)}
            >
              <SectionTitle>{section.title}</SectionTitle>
              <SectionContent>{section.content}</SectionContent>
            </Section>
          ))}
        </ContentArea>

        <Footer>
          <FooterItem>{docCode}</FooterItem>
          <FooterCenter>
            <FooterItem>{dateStr}</FooterItem>
            <FooterItem>v1.0</FooterItem>
          </FooterCenter>
          <FooterItem>Clearance: {dossier.classification}</FooterItem>
        </Footer>
      </MainContent>
    </Container>
  );
}
