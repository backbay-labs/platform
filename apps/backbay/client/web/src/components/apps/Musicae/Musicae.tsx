'use client';

import { useState, useCallback } from 'react';
import styled from 'styled-components';
import { useAudioPlayer } from './useAudioPlayer';
import { Visualizer } from './Visualizer';
import { tracks, formatTime } from './tracks';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgBase};
  overflow: hidden;
`;

const MainPanel = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 20px;
  gap: 16px;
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
  font-size: ${({ theme }) => theme.fontSizes.lg};
  color: ${({ theme }) => theme.colors.textBright};
  letter-spacing: 0.05em;
`;

const ProgressContainer = styled.div`
  width: 100%;
  max-width: 300px;
`;

const ProgressBarWrapper = styled.div`
  width: 100%;
  height: 6px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-radius: 3px;
  overflow: hidden;
  margin-bottom: 8px;
  cursor: pointer;
  position: relative;

  &:hover {
    &::after {
      opacity: 1;
    }
  }
`;

const ProgressFill = styled.div<{ $percent: number }>`
  width: ${({ $percent }) => $percent}%;
  height: 100%;
  background: ${({ theme }) => theme.colors.gold};
  border-radius: 3px;
  transition: width 0.1s linear;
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
  gap: 12px;
`;

const ControlButton = styled.button<{ $primary?: boolean }>`
  width: ${({ $primary }) => ($primary ? '52px' : '40px')};
  height: ${({ $primary }) => ($primary ? '52px' : '40px')};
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
  font-size: ${({ $primary }) => ($primary ? '20px' : '16px')};
  transition: all 0.15s ease;
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme, $primary }) =>
      $primary ? theme.colors.bgVoid : theme.colors.gold};
    ${({ $primary, theme }) =>
      $primary && `box-shadow: ${theme.shadows.goldGlow};`}
  }

  &:active {
    transform: scale(0.95);
  }
`;

const VolumeContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  max-width: 200px;
`;

const VolumeIcon = styled.button`
  font-size: 16px;
  color: ${({ theme }) => theme.colors.textDim};
  background: none;
  border: none;
  cursor: pointer;
  padding: 4px;

  &:hover {
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

const VolumeSlider = styled.input`
  flex: 1;
  height: 4px;
  appearance: none;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-radius: 2px;
  cursor: pointer;

  &::-webkit-slider-thumb {
    appearance: none;
    width: 12px;
    height: 12px;
    background: ${({ theme }) => theme.colors.gold};
    border-radius: 50%;
    cursor: pointer;
    transition: transform 0.1s ease;

    &:hover {
      transform: scale(1.2);
    }
  }

  &::-moz-range-thumb {
    width: 12px;
    height: 12px;
    background: ${({ theme }) => theme.colors.gold};
    border-radius: 50%;
    cursor: pointer;
    border: none;
  }
`;

const PlaylistToggle = styled.button<{ $active: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ $active, theme }) => ($active ? theme.colors.gold : theme.colors.textMuted)};
  background: none;
  border: none;
  cursor: pointer;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  padding: 8px;

  &:hover {
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

const Playlist = styled.div`
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  max-height: 160px;
  overflow-y: auto;
`;

const PlaylistItem = styled.button<{ $active: boolean }>`
  width: 100%;
  padding: 10px 16px;
  background: ${({ $active, theme }) =>
    $active ? theme.colors.goldGlow : 'transparent'};
  border: none;
  border-left: 2px solid ${({ $active, theme }) =>
    $active ? theme.colors.gold : 'transparent'};
  cursor: pointer;
  text-align: left;
  display: flex;
  justify-content: space-between;
  align-items: center;
  transition: background 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const PlaylistTrackInfo = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`;

const PlaylistTitle = styled.span<{ $active: boolean }>`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.textBase};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const PlaylistArtist = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const PlaylistDuration = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  flex-shrink: 0;
  margin-left: 12px;
`;

interface MusicaeProps {
  id: string;
}

export function Musicae({ id }: MusicaeProps) {
  const [state, controls] = useAudioPlayer();
  const [showPlaylist, setShowPlaylist] = useState(false);
  const [previousVolume, setPreviousVolume] = useState(state.volume);

  const progress = state.duration > 0 ? (state.currentTime / state.duration) * 100 : 0;

  const handleProgressClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const percent = (e.clientX - rect.left) / rect.width;
      controls.seek(percent * state.duration);
    },
    [controls, state.duration]
  );

  const handleVolumeChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      controls.setVolume(parseFloat(e.target.value));
    },
    [controls]
  );

  const toggleMute = useCallback(() => {
    if (state.volume > 0) {
      setPreviousVolume(state.volume);
      controls.setVolume(0);
    } else {
      controls.setVolume(previousVolume || 0.7);
    }
  }, [state.volume, previousVolume, controls]);

  const getVolumeIcon = () => {
    if (state.volume === 0) return '🔇';
    if (state.volume < 0.3) return '🔈';
    if (state.volume < 0.7) return '🔉';
    return '🔊';
  };

  return (
    <Container>
      <MainPanel>
        <Visualizer analyserData={state.analyserData} isPlaying={state.isPlaying} />

        <TrackInfo>
          <Artist>{state.currentTrack.artist}</Artist>
          <TrackTitle>{state.currentTrack.title}</TrackTitle>
        </TrackInfo>

        <ProgressContainer>
          <ProgressBarWrapper onClick={handleProgressClick}>
            <ProgressFill $percent={progress} />
          </ProgressBarWrapper>
          <TimeDisplay>
            <span>{formatTime(state.currentTime)}</span>
            <span>{formatTime(state.duration)}</span>
          </TimeDisplay>
        </ProgressContainer>

        <Controls>
          <ControlButton onClick={controls.previous} title="Previous">
            ⏮
          </ControlButton>
          <ControlButton $primary onClick={controls.toggle} title={state.isPlaying ? 'Pause' : 'Play'}>
            {state.isPlaying ? '⏸' : '▶'}
          </ControlButton>
          <ControlButton onClick={controls.next} title="Next">
            ⏭
          </ControlButton>
        </Controls>

        <VolumeContainer>
          <VolumeIcon onClick={toggleMute} title={state.volume === 0 ? 'Unmute' : 'Mute'}>
            {getVolumeIcon()}
          </VolumeIcon>
          <VolumeSlider
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={state.volume}
            onChange={handleVolumeChange}
          />
        </VolumeContainer>

        <PlaylistToggle
          $active={showPlaylist}
          onClick={() => setShowPlaylist(!showPlaylist)}
        >
          {showPlaylist ? '▼ Hide Playlist' : '▲ Show Playlist'}
        </PlaylistToggle>
      </MainPanel>

      {showPlaylist && (
        <Playlist>
          {tracks.map((track, index) => (
            <PlaylistItem
              key={track.id}
              $active={index === state.currentTrackIndex}
              onClick={() => controls.selectTrack(index)}
            >
              <PlaylistTrackInfo>
                <PlaylistTitle $active={index === state.currentTrackIndex}>
                  {track.title}
                </PlaylistTitle>
                <PlaylistArtist>{track.artist}</PlaylistArtist>
              </PlaylistTrackInfo>
              <PlaylistDuration>{formatTime(track.duration)}</PlaylistDuration>
            </PlaylistItem>
          ))}
        </Playlist>
      )}
    </Container>
  );
}
