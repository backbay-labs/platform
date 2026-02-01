// apps/backbay/client/web/src/components/apps/Live/GoLiveModal.tsx

import React, { useState } from "react";
import styled from "styled-components";
import type { StreamCategory, GoLiveResult } from "../../../types/stream";

interface GoLiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGoLive: (result: GoLiveResult) => void;
  goLive: (options: {
    title: string;
    category: StreamCategory;
    distribution: { allow_syndication: boolean; vod_retention_days: number };
  }) => Promise<GoLiveResult>;
}

const categories: { value: StreamCategory; label: string; icon: string }[] = [
  { value: "fab", label: "Fab Run", icon: "⚙" },
  { value: "trading", label: "Trading", icon: "◈" },
  { value: "verification", label: "Verification", icon: "✓" },
  { value: "general", label: "General", icon: "◉" },
];

export function GoLiveModal({ isOpen, onClose, onGoLive, goLive }: GoLiveModalProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<StreamCategory>("general");
  const [allowSyndication, setAllowSyndication] = useState(true);
  const [vodRetention, setVodRetention] = useState(7);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GoLiveResult | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Title is required");
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const res = await goLive({
        title: title.trim(),
        category,
        distribution: {
          allow_syndication: allowSyndication,
          vod_retention_days: vodRetention,
        },
      });
      setResult(res);
      onGoLive(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to go live");
    } finally {
      setIsLoading(false);
    }
  };

  const handleClose = () => {
    setTitle("");
    setCategory("general");
    setResult(null);
    setError(null);
    onClose();
  };

  return (
    <Overlay onClick={handleClose}>
      <Modal onClick={(e) => e.stopPropagation()}>
        <Header>
          <Title>GO LIVE</Title>
          <CloseButton onClick={handleClose}>×</CloseButton>
        </Header>

        {result ? (
          <Content>
            <SuccessMessage>Stream ready!</SuccessMessage>
            <KeySection>
              <KeyLabel>RTMP URL</KeyLabel>
              <KeyValue>{result.rtmp_url}</KeyValue>
            </KeySection>
            <KeySection>
              <KeyLabel>STREAM KEY</KeyLabel>
              <KeyValue $secret>
                {result.stream_key.slice(0, 20)}...
                <CopyButton onClick={() => navigator.clipboard.writeText(result.stream_key)}>
                  Copy
                </CopyButton>
              </KeyValue>
            </KeySection>
            <Instructions>
              Copy these into OBS or your streaming software.
              <br />
              Set keyframe interval to 1 second and disable B-frames.
            </Instructions>
            <ButtonRow>
              <Button onClick={handleClose}>Done</Button>
            </ButtonRow>
          </Content>
        ) : (
          <Form onSubmit={handleSubmit}>
            <Field>
              <Label>STREAM TITLE</Label>
              <Input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="What are you streaming?"
                maxLength={200}
                autoFocus
              />
            </Field>

            <Field>
              <Label>CATEGORY</Label>
              <CategoryGrid>
                {categories.map((cat) => (
                  <CategoryButton
                    key={cat.value}
                    type="button"
                    $selected={category === cat.value}
                    onClick={() => setCategory(cat.value)}
                  >
                    <span>{cat.icon}</span>
                    <span>{cat.label}</span>
                  </CategoryButton>
                ))}
              </CategoryGrid>
            </Field>

            <Field>
              <Label>DISTRIBUTION</Label>
              <CheckboxRow>
                <Checkbox
                  type="checkbox"
                  checked={allowSyndication}
                  onChange={(e) => setAllowSyndication(e.target.checked)}
                />
                <span>Allow syndication to other broadcasters</span>
              </CheckboxRow>
            </Field>

            <Field>
              <Label>VOD RETENTION</Label>
              <Select
                value={vodRetention}
                onChange={(e) => setVodRetention(Number(e.target.value))}
              >
                <option value={-1}>Keep forever</option>
                <option value={1}>1 day</option>
                <option value={7}>7 days</option>
                <option value={30}>30 days</option>
                <option value={90}>90 days</option>
              </Select>
            </Field>

            {error && <ErrorMessage>{error}</ErrorMessage>}

            <ButtonRow>
              <Button type="button" $secondary onClick={handleClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={isLoading}>
                {isLoading ? "Starting..." : "Get Stream Key"}
              </Button>
            </ButtonRow>
          </Form>
        )}
      </Modal>
    </Overlay>
  );
}

// Styled components
const Overlay = styled.div`
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
`;

const Modal = styled.div`
  background: ${({ theme }) => theme.colors.bgBase};
  border: 2px solid ${({ theme }) => theme.colors.borderMid};
  width: 100%;
  max-width: 480px;
  max-height: 90vh;
  overflow-y: auto;
`;

const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Title = styled.h2`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 1.25rem;
  color: ${({ theme }) => theme.colors.gold};
  margin: 0;
  letter-spacing: 0.1em;
`;

const CloseButton = styled.button`
  background: none;
  border: none;
  color: ${({ theme }) => theme.colors.textDim};
  font-size: 24px;
  cursor: pointer;
  padding: 0;
  line-height: 1;

  &:hover {
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

const Content = styled.div`
  padding: 20px;
`;

const Form = styled.form`
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 20px;
`;

const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const Label = styled.label`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 0.75rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textDim};
  letter-spacing: 0.08em;
  text-transform: uppercase;
`;

const Input = styled.input`
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  color: ${({ theme }) => theme.colors.textBright};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 14px;
  padding: 12px;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const Select = styled.select`
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  color: ${({ theme }) => theme.colors.textBright};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 14px;
  padding: 12px;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const CategoryGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
`;

const CategoryButton = styled.button<{ $selected?: boolean }>`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px;
  background: ${({ $selected, theme }) =>
    $selected ? theme.colors.bgRaised : theme.colors.bgVoid};
  border: 1px solid
    ${({ $selected, theme }) =>
      $selected ? theme.colors.gold : theme.colors.borderSubtle};
  color: ${({ $selected, theme }) =>
    $selected ? theme.colors.gold : theme.colors.textDim};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.textBright};
  }
`;

const CheckboxRow = styled.label`
  display: flex;
  align-items: center;
  gap: 10px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: ${({ theme }) => theme.colors.textBase};
  cursor: pointer;
`;

const Checkbox = styled.input`
  accent-color: ${({ theme }) => theme.colors.gold};
`;

const ButtonRow = styled.div`
  display: flex;
  gap: 12px;
  justify-content: flex-end;
  margin-top: 8px;
`;

const Button = styled.button<{ $secondary?: boolean }>`
  padding: 12px 24px;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  cursor: pointer;
  transition: all 0.15s ease;

  background: ${({ $secondary, theme }) =>
    $secondary ? "transparent" : theme.colors.gold};
  border: 1px solid
    ${({ $secondary, theme }) =>
      $secondary ? theme.colors.borderSubtle : theme.colors.gold};
  color: ${({ $secondary, theme }) =>
    $secondary ? theme.colors.textDim : theme.colors.bgVoid};

  &:hover:not(:disabled) {
    background: ${({ $secondary, theme }) =>
      $secondary ? theme.colors.bgRaised : theme.colors.goldDim};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const SuccessMessage = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 1.25rem;
  color: ${({ theme }) => theme.colors.gold};
  text-align: center;
  margin-bottom: 20px;
`;

const KeySection = styled.div`
  margin-bottom: 16px;
`;

const KeyLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 0.7rem;
  color: ${({ theme }) => theme.colors.textDim};
  letter-spacing: 0.08em;
  margin-bottom: 4px;
`;

const KeyValue = styled.div<{ $secret?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textBright};
  background: ${({ theme }) => theme.colors.bgVoid};
  padding: 10px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  justify-content: space-between;
  align-items: center;
  word-break: break-all;
`;

const CopyButton = styled.button`
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  color: ${({ theme }) => theme.colors.textDim};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 11px;
  padding: 4px 8px;
  cursor: pointer;
  margin-left: 8px;
  flex-shrink: 0;

  &:hover {
    color: ${({ theme }) => theme.colors.gold};
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const Instructions = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textDim};
  line-height: 1.5;
  margin: 16px 0;
`;

const ErrorMessage = styled.div`
  color: #c44;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  padding: 10px;
  background: rgba(204, 68, 68, 0.1);
  border: 1px solid rgba(204, 68, 68, 0.3);
`;
