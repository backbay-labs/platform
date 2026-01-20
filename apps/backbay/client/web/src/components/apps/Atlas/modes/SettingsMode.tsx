'use client';

import { memo } from 'react';
import styled from 'styled-components';

const Container = styled.div\`
  flex: 1;
  padding: 24px;
  overflow-y: auto;
  background: \${({ theme }) => theme.colors.bgBase};
\`;

const Header = styled.h1\`
  font-family: \${({ theme }) => theme.fonts.display};
  font-size: 18px;
  font-weight: 600;
  color: \${({ theme }) => theme.colors.textBase};
  margin-bottom: 24px;
\`;

const Section = styled.section\`
  margin-bottom: 32px;
\`;

const SectionTitle = styled.h2\`
  font-family: \${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: \${({ theme }) => theme.colors.textMuted};
  margin-bottom: 12px;
\`;

const Placeholder = styled.div\`
  padding: 16px;
  border: 1px dashed \${({ theme }) => theme.colors.borderMid};
  border-radius: 4px;
  font-family: \${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: \${({ theme }) => theme.colors.textMuted};
\`;

export const SettingsMode = memo(function SettingsMode() {
  return (
    <Container>
      <Header>Settings</Header>
      <Section>
        <SectionTitle>Layout Management</SectionTitle>
        <Placeholder>Template save/load controls will go here</Placeholder>
      </Section>
      <Section>
        <SectionTitle>API Connections</SectionTitle>
        <Placeholder>Exchange and data source configuration</Placeholder>
      </Section>
      <Section>
        <SectionTitle>Preferences</SectionTitle>
        <Placeholder>Theme, keyboard shortcuts, defaults</Placeholder>
      </Section>
    </Container>
  );
});
