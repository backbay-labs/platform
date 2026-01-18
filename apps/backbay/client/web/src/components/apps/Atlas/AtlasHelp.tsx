'use client';

import styled from 'styled-components';
import { KEYBOARD_SHORTCUTS } from './hooks/useAtlasKeyboard';

const Overlay = styled.div`
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.85);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  backdrop-filter: blur(4px);
`;

const Modal = styled.div`
  width: 90%;
  max-width: 600px;
  max-height: 80%;
  overflow-y: auto;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.gold};
  box-shadow: 0 0 30px rgba(212, 168, 75, 0.2);
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderMid};
  background: ${({ theme }) => theme.colors.bgBase};
`;

const Title = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
  margin: 0;
`;

const CloseButton = styled.button`
  padding: 6px 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  transition: all 0.1s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const Content = styled.div`
  padding: 20px;
`;

const Section = styled.div`
  margin-bottom: 24px;

  &:last-child {
    margin-bottom: 0;
  }
`;

const SectionTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0 0 12px 0;
  padding-bottom: 8px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Table = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const Row = styled.div`
  display: grid;
  grid-template-columns: 160px 1fr;
  gap: 16px;
  padding: 6px 0;
`;

const Key = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.gold};
`;

const Description = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textBase};
`;

const CommandList = [
  { cmd: 'QUOTE <symbol>', desc: 'Open quote panel for asset/venue' },
  { cmd: 'WATCH', desc: 'Open watchlist panel' },
  { cmd: 'CHART <symbol>', desc: 'Open chart panel with price history' },
  { cmd: 'NEWS', desc: 'Open news and signals feed' },
  { cmd: 'DEPTH <venue>', desc: 'Open order book depth panel' },
  { cmd: 'MATRIX', desc: 'Open multi-asset comparison grid' },
  { cmd: 'ADD <symbol>', desc: 'Add symbol to watchlist' },
  { cmd: 'LAYOUT SAVE <name>', desc: 'Save current panel layout' },
  { cmd: 'LAYOUT LOAD <name>', desc: 'Load saved layout' },
  { cmd: 'HELP', desc: 'Show this help panel' },
  { cmd: 'REFRESH', desc: 'Refresh all panel data' },
];

interface AtlasHelpProps {
  onClose: () => void;
}

export function AtlasHelp({ onClose }: AtlasHelpProps) {
  return (
    <Overlay onClick={onClose}>
      <Modal onClick={(e) => e.stopPropagation()}>
        <Header>
          <Title>◬ Atlas Terminal Help</Title>
          <CloseButton onClick={onClose}>ESC TO CLOSE</CloseButton>
        </Header>
        <Content>
          <Section>
            <SectionTitle>Commands</SectionTitle>
            <Table>
              {CommandList.map((item) => (
                <Row key={item.cmd}>
                  <Key>{item.cmd}</Key>
                  <Description>{item.desc}</Description>
                </Row>
              ))}
            </Table>
          </Section>

          <Section>
            <SectionTitle>Keyboard Shortcuts</SectionTitle>
            <Table>
              {KEYBOARD_SHORTCUTS.map((item) => (
                <Row key={item.key}>
                  <Key>{item.key}</Key>
                  <Description>{item.action}</Description>
                </Row>
              ))}
            </Table>
          </Section>

          <Section>
            <SectionTitle>Panel Management</SectionTitle>
            <Table>
              <Row>
                <Key>Drag header</Key>
                <Description>Move panel</Description>
              </Row>
              <Row>
                <Key>Drag corner</Key>
                <Description>Resize panel</Description>
              </Row>
              <Row>
                <Key>Click panel</Key>
                <Description>Focus and bring to front</Description>
              </Row>
              <Row>
                <Key>× button</Key>
                <Description>Close panel</Description>
              </Row>
            </Table>
          </Section>

          <Section>
            <SectionTitle>Available Symbols</SectionTitle>
            <Description style={{ lineHeight: 1.6 }}>
              CITADEL_WALLS, FORGE_HAMMERS, VESSEL_HULLS, DUNGEON_GATES, TOWER_SPIRES, GUARD_ARMOR,
              GOTHIC_IDX, BRUTALIST_IDX, ORGANIC_IDX, CITADEL_PRIME, FORGE_DEPTHS, VESSEL_HARBOR,
              CITADEL_EX, FORGE_MKT, VESSEL_DOCK, DEPTHS_BAZAAR, REALM_NEXUS
            </Description>
          </Section>
        </Content>
      </Modal>
    </Overlay>
  );
}
