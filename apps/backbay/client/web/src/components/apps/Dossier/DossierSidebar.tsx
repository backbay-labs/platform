'use client';

import styled from 'styled-components';
import type { DossierSection } from './dossierData';

const Sidebar = styled.aside`
  width: 160px;
  min-width: 160px;
  border-right: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
  display: flex;
  flex-direction: column;
  overflow: hidden;
`;

const SidebarHeader = styled.div`
  padding: 16px 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const SidebarTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  margin: 0;
`;

const NavList = styled.nav`
  flex: 1;
  overflow-y: auto;
  padding: 8px 0;
`;

const NavItem = styled.button<{ $active: boolean }>`
  width: 100%;
  padding: 10px 12px;
  background: ${({ $active, theme }) =>
    $active ? theme.colors.goldGlow : 'transparent'};
  border: none;
  border-left: 2px solid ${({ $active, theme }) =>
    $active ? theme.colors.gold : 'transparent'};
  cursor: pointer;
  text-align: left;
  transition: all 0.15s ease;

  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.medium};
  letter-spacing: 0.02em;
  color: ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.textDim};

  &:hover {
    background: ${({ $active, theme }) =>
      $active ? theme.colors.goldGlow : theme.colors.bgRaised};
    color: ${({ $active, theme }) =>
      $active ? theme.colors.gold : theme.colors.textBase};
  }

  &:focus {
    outline: none;
  }

  &:focus-visible {
    outline: 1px solid ${({ theme }) => theme.colors.gold};
    outline-offset: -1px;
  }
`;

const SidebarFooter = styled.div`
  padding: 12px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const FooterStat = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

interface DossierSidebarProps {
  sections: DossierSection[];
  activeSection: string;
  onSectionClick: (sectionId: string) => void;
  documentId: string;
}

export function DossierSidebar({
  sections,
  activeSection,
  onSectionClick,
  documentId,
}: DossierSidebarProps) {
  const docCode = documentId.slice(0, 3).toUpperCase();
  const sectionCount = sections.length;

  return (
    <Sidebar>
      <SidebarHeader>
        <SidebarTitle>Contents</SidebarTitle>
      </SidebarHeader>

      <NavList>
        {sections.map((section) => (
          <NavItem
            key={section.id}
            $active={activeSection === section.id}
            onClick={() => onSectionClick(section.id)}
          >
            {section.title}
          </NavItem>
        ))}
      </NavList>

      <SidebarFooter>
        <FooterStat>DOC-{docCode}</FooterStat>
        <FooterStat>{sectionCount} Sections</FooterStat>
      </SidebarFooter>
    </Sidebar>
  );
}
