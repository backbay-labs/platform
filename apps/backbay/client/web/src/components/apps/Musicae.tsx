'use client';

import styled from 'styled-components';

interface MusicaeProps {
  id: string;
}

const Container = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: 24px;
  background: ${({ theme }) => theme.colors.bgBase};
  gap: 20px;
`;

const Visualizer = styled.div`
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 3px;
  height: 80px;
  padding: 16px;
`;

const Bar = styled.div<{ $height: number; $color: 'gold' | 'steel' }>`
  width: 6px;
  height: ${({ $height }) => $height}%;
  background: ${({ theme, $color }) =>
    $color === 'gold' ? theme.colors.gold : theme.colors.steel};
  border-radius: 2px;
  opacity: 0.7;
  transition: height 0.1s ease;
`;

const TrackInfo = styled.div`
  text-align: center;
`;

const Artist = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
  text-transform: uppercase;
  letter-spacing: 0.1em;
  margin-bottom: 4px;
`;

const TrackTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.md};
  color: ${({ theme }) => theme.colors.textBright};
  letter-spacing: 0.05em;
`;

const ProgressContainer = styled.div`
  width: 100%;
  max-width: 280px;
`;

const ProgressBar = styled.div`
  width: 100%;
  height: 4px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-radius: 2px;
  overflow: hidden;
  margin-bottom: 8px;
`;

const Progress = styled.div<{ $percent: number }>`
  width: ${({ $percent }) => $percent}%;
  height: 100%;
  background: ${({ theme }) => theme.colors.gold};
  border-radius: 2px;
`;

const TimeDisplay = styled.div`
  display: flex;
  justify-content: space-between;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
`;

const Controls = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
`;

const ControlButton = styled.button<{ $primary?: boolean }>`
  width: ${({ $primary }) => ($primary ? '48px' : '36px')};
  height: ${({ $primary }) => ($primary ? '48px' : '36px')};
  border-radius: 50%;
  background: ${({ theme, $primary }) =>
    $primary ? theme.colors.gold : 'transparent'};
  border: 2px solid
    ${({ theme, $primary }) =>
      $primary ? theme.colors.gold : theme.colors.borderMid};
  color: ${({ theme, $primary }) =>
    $primary ? theme.colors.bgVoid : theme.colors.textDim};
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: ${({ $primary }) => ($primary ? '18px' : '14px')};
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme, $primary }) =>
      $primary ? theme.colors.bgVoid : theme.colors.gold};
    ${({ $primary, theme }) =>
      $primary && `box-shadow: ${theme.shadows.goldGlow};`}
  }
`;

const PlaceholderMessage = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: center;
  margin-top: 16px;
`;

export function Musicae({ id }: MusicaeProps) {
  // Placeholder visualization bars
  const bars = [30, 60, 45, 80, 55, 70, 40, 65, 50, 75, 35, 60, 45, 55, 70];

  return (
    <Container>
      <Visualizer>
        {bars.map((height, i) => (
          <Bar
            key={i}
            $height={height}
            $color={i % 3 === 0 ? 'gold' : 'steel'}
          />
        ))}
      </Visualizer>

      <TrackInfo>
        <Artist>Ambient Ruins</Artist>
        <TrackTitle>The Machine Sleeps</TrackTitle>
      </TrackInfo>

      <ProgressContainer>
        <ProgressBar>
          <Progress $percent={45} />
        </ProgressBar>
        <TimeDisplay>
          <span>02:34</span>
          <span>05:12</span>
        </TimeDisplay>
      </ProgressContainer>

      <Controls>
        <ControlButton>⏮</ControlButton>
        <ControlButton $primary>▶</ControlButton>
        <ControlButton>⏭</ControlButton>
      </Controls>

      <PlaceholderMessage>
        // AUDIO SUBSYSTEM: PENDING INITIALIZATION
      </PlaceholderMessage>
    </Container>
  );
}
