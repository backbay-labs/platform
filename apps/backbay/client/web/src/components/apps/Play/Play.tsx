'use client';

import { useState, useMemo } from 'react';
import styled, { keyframes, css } from 'styled-components';
import { stubGames, gameCategories, installedGames, ownedGames, saleGames, type Game } from './stubData';

interface PlayProps {
  id: string;
}

// Animations
const shimmer = keyframes`
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
`;

const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
`;

const expandRemix = keyframes`
  from {
    opacity: 0;
    max-height: 0;
    transform: translateY(-8px);
  }
  to {
    opacity: 1;
    max-height: 120px;
    transform: translateY(0);
  }
`;

const pulseGlow = keyframes`
  0%, 100% { box-shadow: 0 0 8px rgba(220, 20, 60, 0.3); }
  50% { box-shadow: 0 0 16px rgba(220, 20, 60, 0.5); }
`;

// Layout
const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgBase};
  overflow: hidden;
`;

const Header = styled.header`
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
`;

const Logo = styled.div`
  display: flex;
  align-items: center;
  gap: 2px;
`;

const LogoIcon = styled.span`
  font-size: 18px;
  color: ${({ theme }) => theme.colors.gold};
  margin-right: 8px;
`;

const LogoText = styled.span`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
`;

const LogoLambda = styled.span`
  font-family: 'Times New Roman', 'Cinzel', serif;
  font-size: 17px;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.crimson};
  text-shadow: 0 0 8px ${({ theme }) => theme.colors.crimsonGlow};
  display: inline-block;
  transform: scaleY(1.05);
  letter-spacing: 0;
`;

const HeaderRight = styled.div`
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 12px;
`;

const HeaderStat = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const MainContent = styled.div`
  flex: 1;
  display: flex;
  overflow: hidden;
`;

const Sidebar = styled.nav`
  width: 200px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-right: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
`;

const SidebarSection = styled.div`
  padding: 12px 0;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const SidebarTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  padding: 0 16px 8px;
`;

const NavItem = styled.button<{ $active?: boolean }>`
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 16px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  background: ${({ $active, theme }) => $active ? theme.colors.bgRaised : 'transparent'};
  border: none;
  border-left: 2px solid ${({ $active, theme }) => $active ? theme.colors.gold : 'transparent'};
  color: ${({ $active, theme }) => $active ? theme.colors.textBright : theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;
  text-align: left;

  &:hover {
    background: ${({ theme }) => theme.colors.bgSurface};
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

const NavIcon = styled.span`
  font-size: 14px;
`;

const NavBadge = styled.span`
  margin-left: auto;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  padding: 2px 6px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const MainArea = styled.main`
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;

  &::-webkit-scrollbar {
    width: 8px;
  }
  &::-webkit-scrollbar-track {
    background: ${({ theme }) => theme.colors.bgBase};
  }
  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
    border-radius: 4px;
  }
`;

// Hero Section
const HeroSection = styled.div<{ $bg: string }>`
  position: relative;
  height: 280px;
  background: ${({ $bg }) => $bg};
  padding: 24px;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  overflow: hidden;

  &::before {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(to top, ${({ theme }) => theme.colors.bgBase}f2 0%, ${({ theme }) => theme.colors.bgBase}66 50%, transparent 100%);
  }
`;

const HeroContent = styled.div`
  position: relative;
  z-index: 1;
  animation: ${fadeIn} 0.5s ease-out;
`;

const HeroTitle = styled.h1`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 32px;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: #fff;
  margin: 0 0 8px;
  text-shadow: 0 2px 20px rgba(0, 0, 0, 0.5);
`;

const HeroMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 12px;
`;

const HeroGenre = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.gold};
  text-transform: uppercase;
  letter-spacing: 0.1em;
`;

const HeroRating = styled.span<{ $score: number }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  padding: 3px 8px;
  background: ${({ $score, theme }) =>
    $score >= 90 ? theme.colors.goldGlow :
    $score >= 75 ? theme.colors.steelGlow :
    'rgba(136, 136, 136, 0.2)'};
  color: ${({ $score, theme }) =>
    $score >= 90 ? theme.colors.gold :
    $score >= 75 ? theme.colors.steelBright :
    theme.colors.textDim};
  border-radius: 2px;
`;

const HeroDescription = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 14px;
  line-height: 1.5;
  color: ${({ theme }) => theme.colors.textBase};
  margin: 0 0 16px;
  max-width: 500px;
`;

const HeroActions = styled.div`
  display: flex;
  gap: 12px;
`;

const RemixSection = styled.div<{ $expanded: boolean }>`
  margin-top: 16px;
  overflow: hidden;
  animation: ${({ $expanded }) => $expanded ? css`${expandRemix} 0.35s ease-out forwards` : 'none'};
  opacity: ${({ $expanded }) => $expanded ? 1 : 0};
  max-height: ${({ $expanded }) => $expanded ? '120px' : '0'};
`;

const RemixLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  letter-spacing: 0.15em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.crimson};
  margin-bottom: 10px;
  display: flex;
  align-items: center;
  gap: 8px;

  &::before, &::after {
    content: '';
    flex: 0 0 12px;
    height: 1px;
    background: ${({ theme }) => theme.colors.crimson};
    opacity: 0.5;
  }
`;

const RemixButtons = styled.div`
  display: flex;
  gap: 10px;
`;

const RemixButton = styled.button<{ $delay: number }>`
  padding: 10px 18px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.05em;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.crimsonDim};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textBase};
  cursor: pointer;
  transition: all 0.2s ease;
  opacity: 0;
  transform: translateY(8px);
  animation: ${fadeIn} 0.3s ease-out forwards;
  animation-delay: ${({ $delay }) => $delay}ms;

  &:hover {
    background: ${({ theme }) => theme.colors.crimsonDim};
    border-color: ${({ theme }) => theme.colors.crimson};
    color: ${({ theme }) => theme.colors.textBright};
    animation: ${pulseGlow} 1.5s ease-in-out infinite;
  }
`;

const RemixIcon = styled.span`
  margin-right: 6px;
  font-size: 12px;
`;

const PlayButton = styled.button`
  padding: 12px 32px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  background: ${({ theme }) => theme.colors.gold};
  border: none;
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.bgVoid};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    transform: translateY(-1px);
    box-shadow: ${({ theme }) => theme.shadows.goldGlow};
  }
`;

const SecondaryButton = styled.button`
  padding: 12px 24px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textBase};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.gold};
  }
`;

// Content Sections
const Section = styled.section`
  padding: 24px;
`;

const SectionHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
`;

const SectionTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0;
`;

const SeeAll = styled.button`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.gold};
  background: none;
  border: none;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }
`;

// Game Grid
const GameGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 16px;
`;

const GameCard = styled.div<{ $bg: string }>`
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 4px;
  overflow: hidden;
  cursor: pointer;
  transition: all 0.2s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    transform: translateY(-4px);
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.4);
  }
`;

const GameCover = styled.div<{ $bg: string }>`
  height: 100px;
  background: ${({ $bg }) => $bg};
  position: relative;
`;

const GameBadge = styled.span<{ $type: 'installed' | 'discount' | 'new' }>`
  position: absolute;
  top: 8px;
  right: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  padding: 2px 6px;
  border-radius: 2px;
  text-transform: uppercase;

  ${({ $type, theme }) => {
    switch ($type) {
      case 'installed':
        return css`
          background: ${theme.colors.steelGlow};
          border: 1px solid ${theme.colors.steel};
          color: ${theme.colors.steelBright};
        `;
      case 'discount':
        return css`
          background: ${theme.colors.gold};
          color: ${theme.colors.bgVoid};
        `;
      case 'new':
        return css`
          background: ${theme.colors.gold};
          color: ${theme.colors.bgVoid};
        `;
      default:
        return '';
    }
  }}
`;

const GameInfo = styled.div`
  padding: 12px;
`;

const GameTitle = styled.h3`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0 0 4px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const GameMeta = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
`;

const GameRating = styled.span<{ $score: number }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ $score, theme }) =>
    $score >= 90 ? theme.colors.gold :
    $score >= 75 ? theme.colors.steelBright :
    theme.colors.textDim};
`;

const GamePrice = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const OriginalPrice = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-decoration: line-through;
`;

const CurrentPrice = styled.span<{ $free?: boolean; $discounted?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  font-weight: 600;
  color: ${({ $free, $discounted, theme }) =>
    $free ? theme.colors.gold :
    $discounted ? theme.colors.gold : theme.colors.textBright};
`;

// Library List View
const LibraryList = styled.div`
  display: flex;
  flex-direction: column;
`;

const LibraryItem = styled.div<{ $isPlaying?: boolean }>`
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 16px;
  background: ${({ $isPlaying, theme }) => $isPlaying ? theme.colors.bgRaised : 'transparent'};
  border-left: 2px solid ${({ $isPlaying, theme }) => $isPlaying ? theme.colors.gold : 'transparent'};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgSurface};
  }
`;

const LibraryCover = styled.div<{ $bg: string }>`
  width: 40px;
  height: 40px;
  background: ${({ $bg }) => $bg};
  border-radius: 4px;
  flex-shrink: 0;
`;

const LibraryInfo = styled.div`
  flex: 1;
  min-width: 0;
`;

const LibraryTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: ${({ theme }) => theme.colors.textBright};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const LibraryStats = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const LibraryAction = styled.button<{ $variant?: 'play' | 'install' }>`
  padding: 6px 16px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  text-transform: uppercase;
  border-radius: 2px;
  cursor: pointer;
  transition: all 0.15s ease;

  ${({ $variant, theme }) => $variant === 'play' ? css`
    background: ${theme.colors.gold};
    border: none;
    color: ${theme.colors.bgVoid};
    &:hover {
      background: ${theme.colors.goldDim};
      box-shadow: ${theme.shadows.goldGlow};
    }
  ` : css`
    background: transparent;
    border: 1px solid ${theme.colors.borderMid};
    color: ${theme.colors.textDim};
    &:hover {
      border-color: ${theme.colors.gold};
      color: ${theme.colors.textBright};
    }
  `}
`;

// Game Detail Modal
const DetailOverlay = styled.div`
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0.9);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
`;

const DetailModal = styled.div`
  width: 90%;
  max-width: 600px;
  max-height: 80%;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 8px;
  overflow: hidden;
  animation: ${fadeIn} 0.2s ease-out;
`;

const DetailHeader = styled.div<{ $bg: string }>`
  height: 160px;
  background: ${({ $bg }) => $bg};
  position: relative;

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(to top, ${({ theme }) => theme.colors.bgBase} 0%, transparent 100%);
  }
`;

const DetailContent = styled.div`
  padding: 20px;
  margin-top: -40px;
  position: relative;
  z-index: 1;
`;

const DetailTitle = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 24px;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textBright};
  margin: 0 0 8px;
`;

const DetailMeta = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
`;

const DetailTag = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  padding: 4px 8px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-radius: 2px;
  color: ${({ theme }) => theme.colors.textDim};
`;

const DetailDescription = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  line-height: 1.6;
  color: ${({ theme }) => theme.colors.textBase};
  margin: 0 0 20px;
`;

const DetailStats = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  padding: 16px 0;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  margin-bottom: 20px;
`;

const StatBlock = styled.div`
  text-align: center;
`;

const StatValue = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 18px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.gold};
`;

const StatLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  margin-top: 4px;
`;

const DetailActions = styled.div`
  display: flex;
  gap: 12px;
`;

const CloseButton = styled.button`
  position: absolute;
  top: 12px;
  right: 12px;
  width: 32px;
  height: 32px;
  background: rgba(0, 0, 0, 0.5);
  border: none;
  border-radius: 50%;
  color: ${({ theme }) => theme.colors.textBright};
  font-size: 18px;
  cursor: pointer;
  z-index: 10;

  &:hover {
    background: rgba(0, 0, 0, 0.7);
  }
`;

type ViewType = 'store' | 'library' | 'category';

export function Play({ id }: PlayProps) {
  const [view, setView] = useState<ViewType>('store');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedGame, setSelectedGame] = useState<Game | null>(null);
  const [remixExpanded, setRemixExpanded] = useState(false);

  const featuredGame = stubGames[5]; // Aegis Protocol

  const handleRemixLaunch = (platform: 'chatgpt' | 'claude' | 'cod3x') => {
    const urls = {
      chatgpt: 'https://chat.openai.com',
      claude: 'https://claude.ai',
      cod3x: 'https://cod3x.dev',
    };
    window.open(urls[platform], '_blank');
  };

  const displayedGames = useMemo(() => {
    if (view === 'library') return ownedGames;
    if (selectedCategory) {
      return stubGames.filter(g =>
        g.genre.some(genre => genre.toLowerCase() === selectedCategory) ||
        g.tags.some(tag => tag.toLowerCase() === selectedCategory)
      );
    }
    return stubGames;
  }, [view, selectedCategory]);

  const formatPrice = (game: Game) => {
    if (game.price === 0) return 'Free';
    if (game.discountPercent) {
      return `$${(game.price * (1 - game.discountPercent / 100)).toFixed(2)}`;
    }
    return `$${game.price.toFixed(2)}`;
  };

  const handleCategoryClick = (categoryId: string) => {
    setSelectedCategory(categoryId);
    setView('category');
  };

  return (
    <Container>
      <Header>
        <Logo>
          <LogoIcon>▶</LogoIcon>
          <LogoText>PL</LogoText>
          <LogoLambda>Λ</LogoLambda>
          <LogoText>Y</LogoText>
        </Logo>
        <HeaderRight>
          <HeaderStat>{stubGames.length} titles</HeaderStat>
          <HeaderStat>{installedGames.length} installed</HeaderStat>
        </HeaderRight>
      </Header>
      <MainContent>
      <Sidebar>
        <SidebarSection>
          <NavItem $active={view === 'store'} onClick={() => { setView('store'); setSelectedCategory(null); }}>
            <NavIcon>◈</NavIcon>
            Store
          </NavItem>
          <NavItem $active={view === 'library'} onClick={() => { setView('library'); setSelectedCategory(null); }}>
            <NavIcon>▤</NavIcon>
            Library
            <NavBadge>{ownedGames.length}</NavBadge>
          </NavItem>
        </SidebarSection>

        <SidebarSection>
          <SidebarTitle>Categories</SidebarTitle>
          {gameCategories.map(cat => (
            <NavItem
              key={cat.id}
              $active={selectedCategory === cat.id}
              onClick={() => handleCategoryClick(cat.id)}
            >
              <NavIcon>{cat.icon}</NavIcon>
              {cat.name}
            </NavItem>
          ))}
        </SidebarSection>

        <SidebarSection style={{ marginTop: 'auto' }}>
          <SidebarTitle>Downloads</SidebarTitle>
          <NavItem>
            <NavIcon>↓</NavIcon>
            Queue
            <NavBadge>0</NavBadge>
          </NavItem>
        </SidebarSection>
      </Sidebar>

      <MainArea>
        {view === 'store' && (
          <>
            <HeroSection $bg={featuredGame.coverImage}>
              <HeroContent>
                <HeroMeta>
                  <HeroGenre>{featuredGame.genre.join(' / ')}</HeroGenre>
                  <HeroRating $score={featuredGame.rating}>{featuredGame.rating}% Positive</HeroRating>
                </HeroMeta>
                <HeroTitle>{featuredGame.title}</HeroTitle>
                <HeroDescription>{featuredGame.shortDescription}</HeroDescription>
                <HeroActions>
                  {featuredGame.installed ? (
                    <PlayButton onClick={() => setRemixExpanded(!remixExpanded)}>Play Now</PlayButton>
                  ) : featuredGame.owned ? (
                    <PlayButton onClick={() => setRemixExpanded(!remixExpanded)}>Install</PlayButton>
                  ) : (
                    <PlayButton onClick={() => setRemixExpanded(!remixExpanded)}>Buy ${featuredGame.price}</PlayButton>
                  )}
                  <SecondaryButton onClick={() => setSelectedGame(featuredGame)}>View Details</SecondaryButton>
                </HeroActions>
                <RemixSection $expanded={remixExpanded}>
                  <RemixLabel>remix?</RemixLabel>
                  <RemixButtons>
                    <RemixButton $delay={100} onClick={() => handleRemixLaunch('chatgpt')}>
                      <RemixIcon>◯</RemixIcon>ChatGPT
                    </RemixButton>
                    <RemixButton $delay={200} onClick={() => handleRemixLaunch('claude')}>
                      <RemixIcon>◈</RemixIcon>Claude
                    </RemixButton>
                    <RemixButton $delay={300} onClick={() => handleRemixLaunch('cod3x')}>
                      <RemixIcon>⬡</RemixIcon>Cod3x
                    </RemixButton>
                  </RemixButtons>
                </RemixSection>
              </HeroContent>
            </HeroSection>

            {saleGames.length > 0 && (
              <Section>
                <SectionHeader>
                  <SectionTitle>On Sale</SectionTitle>
                  <SeeAll>See All</SeeAll>
                </SectionHeader>
                <GameGrid>
                  {saleGames.map(game => (
                    <GameCard key={game.id} $bg={game.coverImage} onClick={() => setSelectedGame(game)}>
                      <GameCover $bg={game.coverImage}>
                        <GameBadge $type="discount">-{game.discountPercent}%</GameBadge>
                      </GameCover>
                      <GameInfo>
                        <GameTitle>{game.title}</GameTitle>
                        <GameMeta>
                          <GameRating $score={game.rating}>{game.rating}%</GameRating>
                          <GamePrice>
                            <OriginalPrice>${game.price.toFixed(2)}</OriginalPrice>
                            <CurrentPrice $discounted>{formatPrice(game)}</CurrentPrice>
                          </GamePrice>
                        </GameMeta>
                      </GameInfo>
                    </GameCard>
                  ))}
                </GameGrid>
              </Section>
            )}

            <Section>
              <SectionHeader>
                <SectionTitle>All Games</SectionTitle>
                <SeeAll>See All</SeeAll>
              </SectionHeader>
              <GameGrid>
                {stubGames.map(game => (
                  <GameCard key={game.id} $bg={game.coverImage} onClick={() => setSelectedGame(game)}>
                    <GameCover $bg={game.coverImage}>
                      {game.installed && <GameBadge $type="installed">Installed</GameBadge>}
                    </GameCover>
                    <GameInfo>
                      <GameTitle>{game.title}</GameTitle>
                      <GameMeta>
                        <GameRating $score={game.rating}>{game.rating}%</GameRating>
                        <CurrentPrice $free={game.price === 0}>{formatPrice(game)}</CurrentPrice>
                      </GameMeta>
                    </GameInfo>
                  </GameCard>
                ))}
              </GameGrid>
            </Section>
          </>
        )}

        {view === 'library' && (
          <Section>
            <SectionHeader>
              <SectionTitle>Your Library</SectionTitle>
            </SectionHeader>
            <LibraryList>
              {ownedGames.map(game => (
                <LibraryItem
                  key={game.id}
                  $isPlaying={game.id === 'backbay-imperium'}
                  onClick={() => setSelectedGame(game)}
                >
                  <LibraryCover $bg={game.coverImage} />
                  <LibraryInfo>
                    <LibraryTitle>{game.title}</LibraryTitle>
                    <LibraryStats>
                      {game.hoursPlayed ? `${game.hoursPlayed}h played` : 'Never played'}
                      {game.achievements && ` · ${game.achievements.unlocked}/${game.achievements.total} achievements`}
                    </LibraryStats>
                  </LibraryInfo>
                  <LibraryAction $variant={game.installed ? 'play' : 'install'}>
                    {game.installed ? 'Play' : 'Install'}
                  </LibraryAction>
                </LibraryItem>
              ))}
            </LibraryList>
          </Section>
        )}

        {view === 'category' && selectedCategory && (
          <Section>
            <SectionHeader>
              <SectionTitle>{selectedCategory.charAt(0).toUpperCase() + selectedCategory.slice(1)} Games</SectionTitle>
            </SectionHeader>
            <GameGrid>
              {displayedGames.map(game => (
                <GameCard key={game.id} $bg={game.coverImage} onClick={() => setSelectedGame(game)}>
                  <GameCover $bg={game.coverImage}>
                    {game.installed && <GameBadge $type="installed">Installed</GameBadge>}
                  </GameCover>
                  <GameInfo>
                    <GameTitle>{game.title}</GameTitle>
                    <GameMeta>
                      <GameRating $score={game.rating}>{game.rating}%</GameRating>
                      <CurrentPrice $free={game.price === 0}>{formatPrice(game)}</CurrentPrice>
                    </GameMeta>
                  </GameInfo>
                </GameCard>
              ))}
            </GameGrid>
          </Section>
        )}
      </MainArea>
      </MainContent>

      {selectedGame && (
        <DetailOverlay onClick={() => setSelectedGame(null)}>
          <DetailModal onClick={(e) => e.stopPropagation()}>
            <CloseButton onClick={() => setSelectedGame(null)}>×</CloseButton>
            <DetailHeader $bg={selectedGame.coverImage} />
            <DetailContent>
              <DetailTitle>{selectedGame.title}</DetailTitle>
              <DetailMeta>
                {selectedGame.tags.map(tag => (
                  <DetailTag key={tag}>{tag}</DetailTag>
                ))}
              </DetailMeta>
              <DetailDescription>{selectedGame.description}</DetailDescription>
              <DetailStats>
                <StatBlock>
                  <StatValue>{selectedGame.rating}%</StatValue>
                  <StatLabel>Rating</StatLabel>
                </StatBlock>
                <StatBlock>
                  <StatValue>{selectedGame.reviewCount.toLocaleString()}</StatValue>
                  <StatLabel>Reviews</StatLabel>
                </StatBlock>
                <StatBlock>
                  <StatValue>{selectedGame.size}</StatValue>
                  <StatLabel>Size</StatLabel>
                </StatBlock>
              </DetailStats>
              <DetailActions>
                {selectedGame.installed ? (
                  <PlayButton style={{ flex: 1 }} onClick={() => setRemixExpanded(!remixExpanded)}>Play Now</PlayButton>
                ) : selectedGame.owned ? (
                  <PlayButton style={{ flex: 1 }} onClick={() => setRemixExpanded(!remixExpanded)}>Install</PlayButton>
                ) : (
                  <PlayButton style={{ flex: 1 }} onClick={() => setRemixExpanded(!remixExpanded)}>
                    {selectedGame.price === 0 ? 'Get Free' : `Buy $${selectedGame.price.toFixed(2)}`}
                  </PlayButton>
                )}
                <SecondaryButton>Add to Wishlist</SecondaryButton>
              </DetailActions>
              <RemixSection $expanded={remixExpanded}>
                <RemixLabel>remix?</RemixLabel>
                <RemixButtons>
                  <RemixButton $delay={100} onClick={() => handleRemixLaunch('chatgpt')}>
                    <RemixIcon>◯</RemixIcon>ChatGPT
                  </RemixButton>
                  <RemixButton $delay={200} onClick={() => handleRemixLaunch('claude')}>
                    <RemixIcon>◈</RemixIcon>Claude
                  </RemixButton>
                  <RemixButton $delay={300} onClick={() => handleRemixLaunch('cod3x')}>
                    <RemixIcon>⬡</RemixIcon>Cod3x
                  </RemixButton>
                </RemixButtons>
              </RemixSection>
            </DetailContent>
          </DetailModal>
        </DetailOverlay>
      )}
    </Container>
  );
}
