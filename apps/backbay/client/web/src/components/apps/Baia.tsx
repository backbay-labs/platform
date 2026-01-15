'use client';

import styled from 'styled-components';

interface BaiaProps {
  id: string;
}

const Container = styled.div`
  display: flex;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgBase};
`;

const Canvas = styled.div`
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-right: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  position: relative;
  overflow: hidden;
`;

const SigilPlaceholder = styled.div`
  width: 200px;
  height: 200px;
  border: 2px solid ${({ theme }) => theme.colors.gold};
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;

  &::before {
    content: '';
    position: absolute;
    width: 140px;
    height: 140px;
    border: 1px solid ${({ theme }) => theme.colors.steel};
    transform: rotate(45deg);
  }

  &::after {
    content: '◈';
    font-size: 48px;
    color: ${({ theme }) => theme.colors.gold};
  }
`;

const Sidebar = styled.div`
  width: 200px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const Section = styled.div``;

const SectionTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  margin-bottom: 8px;
`;

const Input = styled.input`
  width: 100%;
  padding: 8px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};

  &:focus {
    border-color: ${({ theme }) => theme.colors.gold};
    outline: none;
  }
`;

const RadioGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const RadioLabel = styled.label`
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDim};
  cursor: pointer;

  &:hover {
    color: ${({ theme }) => theme.colors.textBase};
  }

  input {
    accent-color: ${({ theme }) => theme.colors.gold};
  }
`;

const Slider = styled.input`
  width: 100%;
  accent-color: ${({ theme }) => theme.colors.gold};
`;

const ButtonRow = styled.div`
  display: flex;
  gap: 8px;
  margin-top: auto;
`;

const Button = styled.button<{ $primary?: boolean }>`
  flex: 1;
  padding: 10px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  background: ${({ theme, $primary }) =>
    $primary ? theme.colors.gold : 'transparent'};
  color: ${({ theme, $primary }) =>
    $primary ? theme.colors.bgVoid : theme.colors.textDim};
  border: 1px solid
    ${({ theme, $primary }) =>
      $primary ? theme.colors.gold : theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  transition: all 0.15s ease;

  &:hover {
    ${({ $primary, theme }) =>
      $primary
        ? `box-shadow: ${theme.shadows.goldGlow};`
        : `
      border-color: ${theme.colors.textDim};
      color: ${theme.colors.textBase};
    `}
  }
`;

export function Baia({ id }: BaiaProps) {
  return (
    <Container>
      <Canvas>
        <SigilPlaceholder />
      </Canvas>
      <Sidebar>
        <Section>
          <SectionTitle>Seed</SectionTitle>
          <Input type="text" defaultValue="183756" />
        </Section>

        <Section>
          <SectionTitle>Style</SectionTitle>
          <RadioGroup>
            <RadioLabel>
              <input type="radio" name="style" defaultChecked /> Gothic
            </RadioLabel>
            <RadioLabel>
              <input type="radio" name="style" /> Circuit
            </RadioLabel>
            <RadioLabel>
              <input type="radio" name="style" /> Runic
            </RadioLabel>
            <RadioLabel>
              <input type="radio" name="style" /> Organic
            </RadioLabel>
          </RadioGroup>
        </Section>

        <Section>
          <SectionTitle>Complexity</SectionTitle>
          <Slider type="range" min="1" max="10" defaultValue="5" />
        </Section>

        <Section>
          <SectionTitle>Color</SectionTitle>
          <RadioGroup>
            <RadioLabel>
              <input type="radio" name="color" defaultChecked /> Gold
            </RadioLabel>
            <RadioLabel>
              <input type="radio" name="color" /> Steel
            </RadioLabel>
            <RadioLabel>
              <input type="radio" name="color" /> Mono
            </RadioLabel>
          </RadioGroup>
        </Section>

        <ButtonRow>
          <Button $primary>Generate</Button>
          <Button>Export</Button>
        </ButtonRow>
      </Sidebar>
    </Container>
  );
}
