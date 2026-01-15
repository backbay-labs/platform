'use client';

import styled, { keyframes } from 'styled-components';

interface PlayProps {
  id: string;
}

const pulse = keyframes`
  0%, 100% { box-shadow: 0 0 20px #d4a84b33; }
  50% { box-shadow: 0 0 40px #d4a84b55; }
`;

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 20px;
  background: ${({ theme }) => theme.colors.bgBase};
  gap: 20px;
`;

const CoreSection = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
`;

const Core = styled.button`
  width: 120px;
  height: 120px;
  border: 3px solid ${({ theme }) => theme.colors.gold};
  border-radius: 8px;
  background: ${({ theme }) => theme.colors.bgVoid};
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.lg};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.gold};
  text-transform: uppercase;
  letter-spacing: 0.1em;
  cursor: pointer;
  animation: ${pulse} 2s ease-in-out infinite;
  transition: transform 0.1s ease;

  &:hover {
    transform: scale(1.02);
  }

  &:active {
    transform: scale(0.98);
  }
`;

const PowerDisplay = styled.div`
  text-align: center;
`;

const PowerValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes['2xl']};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  color: ${({ theme }) => theme.colors.textBright};
`;

const PowerRate = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.steelBright};
`;

const SectionTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  padding-bottom: 8px;
`;

const SubsystemsSection = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const Subsystem = styled.div<{ $locked?: boolean }>`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  opacity: ${({ $locked }) => ($locked ? 0.5 : 1)};
`;

const SubsystemIcon = styled.div<{ $active?: boolean }>`
  width: 20px;
  height: 20px;
  border: 2px solid
    ${({ theme, $active }) =>
      $active ? theme.colors.gold : theme.colors.borderMid};
  border-radius: 2px;
  background: ${({ theme, $active }) =>
    $active ? theme.colors.goldGlow : 'transparent'};
`;

const SubsystemInfo = styled.div`
  flex: 1;
`;

const SubsystemName = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ theme }) => theme.colors.textBase};
`;

const SubsystemStats = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
`;

const UpgradeButton = styled.button<{ $locked?: boolean }>`
  padding: 6px 12px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  background: ${({ $locked }) => ($locked ? 'transparent' : 'transparent')};
  border: 1px solid
    ${({ theme, $locked }) =>
      $locked ? theme.colors.borderSubtle : theme.colors.gold};
  border-radius: 2px;
  color: ${({ theme, $locked }) =>
    $locked ? theme.colors.textMuted : theme.colors.gold};
  cursor: ${({ $locked }) => ($locked ? 'not-allowed' : 'pointer')};
  transition: all 0.15s ease;

  &:hover:not(:disabled) {
    background: ${({ theme, $locked }) =>
      $locked ? 'transparent' : theme.colors.goldGlow};
  }
`;

const ArchivesSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const ArchiveEntry = styled.div<{ $locked?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme, $locked }) =>
    $locked ? theme.colors.textMuted : theme.colors.textDim};
  display: flex;
  align-items: center;
  gap: 8px;

  &::before {
    content: '${({ $locked }) => ($locked ? '◇' : '◆')}';
    color: ${({ theme, $locked }) =>
      $locked ? theme.colors.textMuted : theme.colors.gold};
  }
`;

export function Play({ id }: PlayProps) {
  return (
    <Container>
      <CoreSection>
        <Core>CORE</Core>
        <PowerDisplay>
          <PowerValue>1,247</PowerValue>
          <PowerRate>+12/sec</PowerRate>
        </PowerDisplay>
      </CoreSection>

      <SubsystemsSection>
        <SectionTitle>Subsystems</SectionTitle>

        <Subsystem>
          <SubsystemIcon $active />
          <SubsystemInfo>
            <SubsystemName>Cogitator Array</SubsystemName>
            <SubsystemStats>Lv.3 · +5/sec</SubsystemStats>
          </SubsystemInfo>
          <UpgradeButton>50</UpgradeButton>
        </Subsystem>

        <Subsystem>
          <SubsystemIcon $active />
          <SubsystemInfo>
            <SubsystemName>Plasma Conduit</SubsystemName>
            <SubsystemStats>Lv.2 · +3/sec</SubsystemStats>
          </SubsystemInfo>
          <UpgradeButton>30</UpgradeButton>
        </Subsystem>

        <Subsystem $locked>
          <SubsystemIcon />
          <SubsystemInfo>
            <SubsystemName>Void Shield</SubsystemName>
            <SubsystemStats>LOCKED</SubsystemStats>
          </SubsystemInfo>
          <UpgradeButton $locked>100</UpgradeButton>
        </Subsystem>

        <Subsystem $locked>
          <SubsystemIcon />
          <SubsystemInfo>
            <SubsystemName>Astropathic Choir</SubsystemName>
            <SubsystemStats>LOCKED</SubsystemStats>
          </SubsystemInfo>
          <UpgradeButton $locked>500</UpgradeButton>
        </Subsystem>
      </SubsystemsSection>

      <ArchivesSection>
        <SectionTitle>Archives</SectionTitle>
        <ArchiveEntry>&quot;The machine-spirit awakens...&quot;</ArchiveEntry>
        <ArchiveEntry $locked>Unlock Void Shield to reveal</ArchiveEntry>
      </ArchivesSection>
    </Container>
  );
}
