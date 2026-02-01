'use client';

import styled, { keyframes } from 'styled-components';
import { BackbayIcon } from '@/components/icons/BackbayIcon';

const pulse = keyframes`
  0%, 100% { opacity: 0.6; }
  50% { opacity: 1; }
`;

const Container = styled.div`
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: ${({ theme }) => theme.colors.bgVoid};
  padding: 48px 24px;
  overflow-y: auto;
`;

const Header = styled.header`
  text-align: center;
  margin-bottom: 48px;
`;

const Logo = styled.div`
  margin-bottom: 24px;
  animation: ${pulse} 3s ease-in-out infinite;
  color: ${({ theme }) => theme.colors.textBright};
`;

const Title = styled.h1`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 1.5rem;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0 0 12px 0;
`;

const Tagline = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme }) => theme.colors.textDim};
  margin: 0;
`;

const Divider = styled.div`
  width: 60px;
  height: 2px;
  background: ${({ theme }) => theme.colors.gold};
  margin: 32px auto;
`;

const Section = styled.section`
  margin-bottom: 32px;
`;

const SectionTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
  margin: 0 0 16px 0;
`;

const ProjectList = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;
`;

const ProjectItem = styled.li`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};

  &:last-child {
    border-bottom: none;
  }
`;

const ProjectIcon = styled.span`
  font-size: 20px;
  width: 32px;
  text-align: center;
  color: ${({ theme }) => theme.colors.textBase};
`;

const ProjectInfo = styled.div`
  flex: 1;
`;

const ProjectName = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
`;

const ProjectDesc = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
`;

const DesktopPrompt = styled.div`
  text-align: center;
  padding: 20px;
  margin: 24px 0;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  background: ${({ theme }) => theme.colors.bgSurface};
`;

const PromptText = styled.p`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.steelBright};
  margin: 0;
`;

const Footer = styled.footer`
  margin-top: auto;
  padding-top: 32px;
  text-align: center;
`;

const ContactLink = styled.a`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.gold};
  text-decoration: none;
  transition: opacity 0.15s ease;

  &:hover {
    opacity: 0.8;
  }
`;

const Copyright = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 16px 0 0 0;
`;

const PLATFORMS = [
  { icon: '◉', name: 'Origin', desc: 'Identity infrastructure' },
  { icon: '⚕', name: 'Medica', desc: 'Healthcare technology' },
  { icon: '⚔', name: 'Imperium', desc: 'Enterprise operations' },
];

const OPEN_SOURCE = [
  { icon: '⟁', name: 'Cod3x', desc: 'Security toolkit' },
  { icon: '◇', name: 'Glia', desc: 'AI orchestration' },
  { icon: '⛊', name: 'Aegis Net', desc: 'Threat detection' },
];

export function MobileLanding() {
  return (
    <Container>
      <Header>
        <Logo><BackbayIcon size={48} /></Logo>
        <Title>Backbay Industries</Title>
        <Tagline>A holding company for digital ventures</Tagline>
      </Header>

      <Divider />

      <Section>
        <SectionTitle>Premier Platforms</SectionTitle>
        <ProjectList>
          {PLATFORMS.map((p) => (
            <ProjectItem key={p.name}>
              <ProjectIcon>{p.icon}</ProjectIcon>
              <ProjectInfo>
                <ProjectName>{p.name}</ProjectName>
                <ProjectDesc>{p.desc}</ProjectDesc>
              </ProjectInfo>
            </ProjectItem>
          ))}
        </ProjectList>
      </Section>

      <Section>
        <SectionTitle>Open Source</SectionTitle>
        <ProjectList>
          {OPEN_SOURCE.map((p) => (
            <ProjectItem key={p.name}>
              <ProjectIcon>{p.icon}</ProjectIcon>
              <ProjectInfo>
                <ProjectName>{p.name}</ProjectName>
                <ProjectDesc>{p.desc}</ProjectDesc>
              </ProjectInfo>
            </ProjectItem>
          ))}
        </ProjectList>
      </Section>

      <DesktopPrompt>
        <PromptText>// ACCESS FULL TERMINAL FROM DESKTOP</PromptText>
      </DesktopPrompt>

      <Divider />

      <Footer>
        <ContactLink href="mailto:contact@backbay.io">
          contact@backbay.io
        </ContactLink>
        <Copyright>© MMXXVI Backbay Industries</Copyright>
      </Footer>
    </Container>
  );
}
