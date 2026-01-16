// apps/backbay/client/web/src/components/apps/Live/StreamChat.tsx

import React, { useState, useRef, useEffect } from "react";
import styled from "styled-components";
import { useStreamChat } from "../../../hooks/useStreams";
import { useAuthStore } from "../../../state/authStore";

interface StreamChatProps {
  streamerDid: string;
}

export function StreamChat({ streamerDid }: StreamChatProps) {
  const { messages, isLoading, sendMessage } = useStreamChat(streamerDid);
  const { isAuthenticated } = useAuthStore();
  const [inputValue, setInputValue] = useState("");
  const [isSending, setIsSending] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isSending) return;

    setIsSending(true);
    try {
      await sendMessage(inputValue.trim());
      setInputValue("");
    } catch (error) {
      console.error("Failed to send message:", error);
    } finally {
      setIsSending(false);
    }
  };

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  return (
    <Container>
      <Header>
        <Title>CHAT</Title>
        <MessageCount>{messages.length} messages</MessageCount>
      </Header>

      <MessagesContainer>
        {isLoading ? (
          <LoadingMessage>Loading chat...</LoadingMessage>
        ) : messages.length === 0 ? (
          <EmptyMessage>No messages yet. Be the first!</EmptyMessage>
        ) : (
          messages.map((msg) => (
            <Message key={msg.id}>
              <MessageMeta>
                <Sender $verified={msg.sender.is_verified}>
                  {msg.sender.display_name}
                </Sender>
                <Time>{formatTime(msg.created_at)}</Time>
              </MessageMeta>
              <MessageText>{msg.text}</MessageText>
            </Message>
          ))
        )}
        <div ref={messagesEndRef} />
      </MessagesContainer>

      <InputContainer onSubmit={handleSubmit}>
        {isAuthenticated ? (
          <>
            <Input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Type a message..."
              maxLength={500}
              disabled={isSending}
            />
            <SendButton type="submit" disabled={!inputValue.trim() || isSending}>
              Send
            </SendButton>
          </>
        ) : (
          <LoginPrompt>Sign in to chat</LoginPrompt>
        )}
      </InputContainer>
    </Container>
  );
}

// Styled components
const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Title = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 0.75rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textDim};
  letter-spacing: 0.08em;
`;

const MessageCount = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 0.7rem;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const MessagesContainer = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;

  &::-webkit-scrollbar {
    width: 4px;
  }
  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
  }
`;

const Message = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const MessageMeta = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const Sender = styled.span<{ $verified?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  font-weight: 600;
  color: ${({ $verified, theme }) =>
    $verified ? theme.colors.gold : theme.colors.textBright};

  ${({ $verified }) =>
    $verified &&
    `
    &::after {
      content: " \u2713";
      font-size: 10px;
    }
  `}
`;

const Time = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const MessageText = styled.p`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: ${({ theme }) => theme.colors.textBase};
  margin: 0;
  line-height: 1.4;
  word-break: break-word;
`;

const LoadingMessage = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: center;
  padding: 20px;
`;

const EmptyMessage = styled(LoadingMessage)``;

const InputContainer = styled.form`
  display: flex;
  gap: 8px;
  padding: 12px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Input = styled.input`
  flex: 1;
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  color: ${({ theme }) => theme.colors.textBright};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  padding: 10px;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.borderMid};
  }

  &:disabled {
    opacity: 0.5;
  }

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }
`;

const SendButton = styled.button`
  background: ${({ theme }) => theme.colors.gold};
  border: none;
  color: ${({ theme }) => theme.colors.bgVoid};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 12px;
  font-weight: 600;
  padding: 10px 16px;
  cursor: pointer;
  transition: background 0.15s ease;

  &:hover:not(:disabled) {
    background: ${({ theme }) => theme.colors.goldDim};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const LoginPrompt = styled.div`
  flex: 1;
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: 13px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: center;
  padding: 10px;
`;
