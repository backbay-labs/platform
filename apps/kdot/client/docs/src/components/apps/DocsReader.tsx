'use client';

import { useState } from 'react';
import styled from 'styled-components';
import { motion } from 'motion/react';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--bg-base);
  color: var(--text-base);
  font-family: var(--font-body);
`;

const Sidebar = styled.aside`
  width: 240px;
  background: var(--bg-surface);
  border-right: 1px solid var(--border-subtle);
  padding: 16px 0;
  overflow-y: auto;
  flex-shrink: 0;
`;

const Main = styled.main`
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
`;

const Content = styled.div`
  flex: 1;
  padding: 32px 40px;
  overflow-y: auto;
`;

const Layout = styled.div`
  display: flex;
  height: 100%;
`;

const NavSection = styled.div`
  margin-bottom: 24px;
`;

const NavTitle = styled.h3`
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.15em;
  color: var(--text-muted);
  padding: 0 16px;
  margin-bottom: 8px;
  font-family: var(--font-mono);

  &::before {
    content: '//';
    color: var(--accent);
    margin-right: 6px;
  }
`;

const NavItem = styled.button<{ $active?: boolean }>`
  width: 100%;
  text-align: left;
  padding: 8px 16px;
  background: ${({ $active }) => ($active ? 'var(--accent-glow)' : 'transparent')};
  border: none;
  border-left: 2px solid ${({ $active }) => ($active ? 'var(--accent)' : 'transparent')};
  color: ${({ $active }) => ($active ? 'var(--accent)' : 'var(--text-dim)')};
  font-size: 13px;
  cursor: pointer;
  transition: all 0.15s ease;
  font-family: var(--font-body);

  &:hover {
    background: var(--bg-raised);
    color: var(--text-base);
    border-left-color: var(--accent-dim);
  }
`;

const Title = styled.h1`
  font-family: var(--font-display);
  font-size: 32px;
  color: var(--accent);
  margin-bottom: 16px;
  font-weight: 600;
  letter-spacing: -0.01em;
`;

const Subtitle = styled.p`
  font-size: 16px;
  color: var(--text-dim);
  margin-bottom: 32px;
  line-height: 1.6;
`;

const Section = styled.section`
  margin-bottom: 32px;
`;

const SectionTitle = styled.h2`
  font-family: var(--font-display);
  font-size: 20px;
  color: var(--text-bright);
  margin-bottom: 12px;
  font-weight: 500;
  display: flex;
  align-items: center;
  gap: 8px;

  &::before {
    content: '>';
    color: var(--accent);
    font-family: var(--font-mono);
  }
`;

const Paragraph = styled.p`
  font-size: 15px;
  color: var(--text-base);
  line-height: 1.7;
  margin-bottom: 16px;
`;

const CodeBlock = styled.pre`
  background: var(--bg-void);
  border: 1px solid var(--border-subtle);
  border-radius: 2px;
  padding: 16px;
  font-family: var(--font-mono);
  font-size: 13px;
  color: var(--text-dim);
  overflow-x: auto;
  margin-bottom: 16px;
  position: relative;

  &::before {
    content: 'KERNEL';
    position: absolute;
    top: 8px;
    right: 12px;
    font-size: 9px;
    color: var(--accent);
    letter-spacing: 0.1em;
    opacity: 0.6;
  }
`;

const TerminalPrompt = styled.span`
  color: var(--accent);

  &::before {
    content: '>';
    margin-right: 8px;
  }
`;

const FeatureList = styled.div`
  display: grid;
  gap: 12px;
`;

const FeatureItem = styled.div`
  display: flex;
  gap: 12px;
  padding: 12px 16px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: 2px;

  &:hover {
    border-color: var(--accent);
    box-shadow: 0 0 12px var(--accent-glow);
  }
`;

const FeatureIcon = styled.span`
  font-family: var(--font-mono);
  color: var(--accent);
  font-weight: 600;
  min-width: 24px;
`;

const FeatureText = styled.div`
  flex: 1;
`;

const FeatureTitle = styled.span`
  color: var(--text-bright);
  font-weight: 500;
`;

const FeatureDesc = styled.span`
  color: var(--text-muted);
  font-size: 13px;
  margin-left: 8px;
`;

const NAV_ITEMS = [
  { id: 'overview', title: 'Overview', section: 'Getting Started' },
  { id: 'installation', title: 'Installation', section: 'Getting Started' },
  { id: 'quickstart', title: 'Quick Start', section: 'Getting Started' },
  { id: 'architecture', title: 'Architecture', section: 'Kernel Concepts' },
  { id: 'workcells', title: 'Workcells', section: 'Kernel Concepts' },
  { id: 'beads', title: 'Beads Work Graph', section: 'Kernel Concepts' },
  { id: 'routing', title: 'Task Routing', section: 'Kernel Concepts' },
];

interface DocsReaderProps {
  windowId: string;
}

export function DocsReader({ windowId }: DocsReaderProps) {
  const [activeDoc, setActiveDoc] = useState('overview');

  const groupedNav = NAV_ITEMS.reduce((acc, item) => {
    if (!acc[item.section]) acc[item.section] = [];
    acc[item.section].push(item);
    return acc;
  }, {} as Record<string, typeof NAV_ITEMS>);

  return (
    <Container>
      <Layout>
        <Sidebar>
          {Object.entries(groupedNav).map(([section, items]) => (
            <NavSection key={section}>
              <NavTitle>{section}</NavTitle>
              {items.map((item) => (
                <NavItem
                  key={item.id}
                  $active={activeDoc === item.id}
                  onClick={() => setActiveDoc(item.id)}
                >
                  {item.title}
                </NavItem>
              ))}
            </NavSection>
          ))}
        </Sidebar>

        <Main>
          <Content>
            <motion.div
              key={activeDoc}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              {activeDoc === 'overview' && (
                <>
                  <Title>Kernel Design of Thought</Title>
                  <Subtitle>
                    Compile thought into territory. Ship verifiable services. Forge living culture.
                  </Subtitle>

                  <Section>
                    <SectionTitle>What is KDoT?</SectionTitle>
                    <Paragraph>
                      KDoT is a kernel orchestrator that schedules tasks from the Beads work graph
                      to isolated Workcells running various LLM toolchains. It transforms creative
                      intent into deterministic, verifiable outputs.
                    </Paragraph>
                    <Paragraph>
                      Built on the principle that intelligence should compound, KDoT routes tasks
                      to the optimal toolchain based on risk, complexity, and required capabilities.
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Core Capabilities</SectionTitle>
                    <FeatureList>
                      <FeatureItem>
                        <FeatureIcon>[D]</FeatureIcon>
                        <FeatureText>
                          <FeatureTitle>DESIGN</FeatureTitle>
                          <FeatureDesc>Transform requirements into structured specifications</FeatureDesc>
                        </FeatureText>
                      </FeatureItem>
                      <FeatureItem>
                        <FeatureIcon>[S]</FeatureIcon>
                        <FeatureText>
                          <FeatureTitle>SYNTHESIZE</FeatureTitle>
                          <FeatureDesc>Generate code, assets, and artifacts from specifications</FeatureDesc>
                        </FeatureText>
                      </FeatureItem>
                      <FeatureItem>
                        <FeatureIcon>[A]</FeatureIcon>
                        <FeatureText>
                          <FeatureTitle>ALIGN</FeatureTitle>
                          <FeatureDesc>Verify outputs against quality gates and constraints</FeatureDesc>
                        </FeatureText>
                      </FeatureItem>
                    </FeatureList>
                  </Section>
                </>
              )}

              {activeDoc === 'installation' && (
                <>
                  <Title>Installation</Title>
                  <Subtitle>Get the KDoT kernel running in your environment.</Subtitle>

                  <Section>
                    <SectionTitle>Prerequisites</SectionTitle>
                    <Paragraph>
                      KDoT requires mise for toolchain management. Install it first:
                    </Paragraph>
                    <CodeBlock>
{`curl https://mise.run | sh
echo 'eval "$(~/.local/bin/mise activate zsh)"' >> ~/.zshrc
source ~/.zshrc`}
                    </CodeBlock>
                  </Section>

                  <Section>
                    <SectionTitle>Install Tools</SectionTitle>
                    <CodeBlock>
{`mise install

# Verify installation
mise current
# python  3.12.12
# node    24.11.0
# bun     1.1.24
# rust    1.85.1`}
                    </CodeBlock>
                  </Section>

                  <Section>
                    <SectionTitle>Build the Kernel</SectionTitle>
                    <CodeBlock>
{`cd crates && cargo build --release

# Run kernel
./target/release/cyntra run --once`}
                    </CodeBlock>
                  </Section>
                </>
              )}

              {activeDoc === 'quickstart' && (
                <>
                  <Title>Quick Start</Title>
                  <Subtitle>Ship your first verifiable service in minutes.</Subtitle>

                  <Section>
                    <SectionTitle>Initialize Workspace</SectionTitle>
                    <CodeBlock>
{`# Initialize kernel configuration
cyntra init

# This creates:
# .cyntra/config.yaml  - Kernel configuration
# .beads/issues.jsonl  - Work graph`}
                    </CodeBlock>
                  </Section>

                  <Section>
                    <SectionTitle>Create Your First Task</SectionTitle>
                    <CodeBlock>
{`# Add a task to the work graph
cyntra issue create \\
  --title "Implement auth module" \\
  --labels "dk_risk:low,dk_size:small"

# Run the kernel
cyntra run --once`}
                    </CodeBlock>
                  </Section>
                </>
              )}

              {activeDoc === 'architecture' && (
                <>
                  <Title>Architecture</Title>
                  <Subtitle>Understanding KDoT's layered design.</Subtitle>

                  <Section>
                    <SectionTitle>System Layers</SectionTitle>
                    <CodeBlock>
{`+-----------------------------------------------+
|  Desktop App (React + Tauri)                  |
|  Projects, Terminals, Runs, Kernel Monitor    |
+------------------------+----------------------+
                         |
+------------------------v----------------------+
|  Cyntra Kernel (Scheduler > Dispatcher)       |
|  Routes tasks via .cyntra/config.yaml rules   |
+------------------------+----------------------+
                         | spawn workcells
+------------------------v----------------------+
|  Workcell Pool (isolated git worktrees)       |
|  Codex | Claude | OpenCode | Crush            |
+------------------------+----------------------+
                         | Patch + Proof
+------------------------v----------------------+
|  Quality Gates: pytest, mypy, ruff            |
+-----------------------------------------------+`}
                    </CodeBlock>
                  </Section>
                </>
              )}

              {activeDoc === 'workcells' && (
                <>
                  <Title>Workcells</Title>
                  <Subtitle>Isolated execution environments for LLM agents.</Subtitle>

                  <Section>
                    <SectionTitle>What are Workcells?</SectionTitle>
                    <Paragraph>
                      Workcells are isolated git worktrees where LLM toolchains execute tasks.
                      Each workcell provides a clean, sandboxed environment that prevents
                      cross-contamination between concurrent executions.
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Workcell Lifecycle</SectionTitle>
                    <CodeBlock>
{`# List active workcells
cyntra workcell ls

# Inspect a workcell
cyntra workcell inspect <workcell-id>

# Clean up stale workcells
cyntra workcell prune`}
                    </CodeBlock>
                  </Section>
                </>
              )}

              {activeDoc === 'beads' && (
                <>
                  <Title>Beads Work Graph</Title>
                  <Subtitle>The single source of truth for all tasks.</Subtitle>

                  <Section>
                    <SectionTitle>Understanding Beads</SectionTitle>
                    <Paragraph>
                      Beads is a work graph stored in <code>.beads/issues.jsonl</code>. Each bead
                      represents a task with dependencies, labels, and state. The kernel reads
                      from this graph to determine what work needs to be done.
                    </Paragraph>
                  </Section>

                  <Section>
                    <SectionTitle>Task Labels</SectionTitle>
                    <FeatureList>
                      <FeatureItem>
                        <FeatureIcon>dk_risk</FeatureIcon>
                        <FeatureText>
                          <FeatureTitle>Risk Level</FeatureTitle>
                          <FeatureDesc>low | medium | high - affects routing and verification</FeatureDesc>
                        </FeatureText>
                      </FeatureItem>
                      <FeatureItem>
                        <FeatureIcon>dk_size</FeatureIcon>
                        <FeatureText>
                          <FeatureTitle>Task Size</FeatureTitle>
                          <FeatureDesc>small | medium | large - affects parallelization</FeatureDesc>
                        </FeatureText>
                      </FeatureItem>
                      <FeatureItem>
                        <FeatureIcon>dk_tool</FeatureIcon>
                        <FeatureText>
                          <FeatureTitle>Toolchain Hint</FeatureTitle>
                          <FeatureDesc>codex | claude | opencode | crush - forces specific routing</FeatureDesc>
                        </FeatureText>
                      </FeatureItem>
                    </FeatureList>
                  </Section>
                </>
              )}

              {activeDoc === 'routing' && (
                <>
                  <Title>Task Routing</Title>
                  <Subtitle>How the kernel dispatches work to toolchains.</Subtitle>

                  <Section>
                    <SectionTitle>Routing Rules</SectionTitle>
                    <Paragraph>
                      The kernel uses a rule-based system to route tasks to the optimal toolchain.
                      Rules are defined in <code>.cyntra/config.yaml</code> and evaluated in order.
                    </Paragraph>
                    <CodeBlock>
{`# .cyntra/config.yaml
routing:
  rules:
    - match:
        labels:
          dk_risk: high
      toolchain: codex
      strategy: speculate_vote

    - match:
        labels:
          dk_size: small
      toolchain: opencode

    - default:
        toolchain: claude`}
                    </CodeBlock>
                  </Section>

                  <Section>
                    <SectionTitle>Speculate + Vote</SectionTitle>
                    <Paragraph>
                      For high-risk tasks, the kernel can run multiple agents in parallel using
                      the Speculate+Vote strategy. Each agent produces a candidate solution,
                      and the best passing result is selected.
                    </Paragraph>
                  </Section>
                </>
              )}
            </motion.div>
          </Content>
        </Main>
      </Layout>
    </Container>
  );
}
