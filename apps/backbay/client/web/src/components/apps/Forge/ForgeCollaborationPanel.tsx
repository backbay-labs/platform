'use client';

import { useMemo, useState } from 'react';
import styled from 'styled-components';
import type { CommentThread, PresenceEntry } from '../../../lib/api/collaboration';

interface ForgeCollaborationPanelProps {
  projectName: string | null;
  comments: CommentThread[];
  presence: PresenceEntry[];
  isLoadingComments: boolean;
  isLoadingPresence: boolean;
  onCreateComment: (body: string) => void;
  onAddReply: (commentId: string, body: string) => void;
  onToggleResolved: (commentId: string, resolved: boolean) => void;
  onRefreshComments: () => void;
  onClose: () => void;
}

const Panel = styled.div`
  width: 320px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-left: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  flex-direction: column;
`;

const PanelHeader = styled.div`
  padding: 12px 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const PanelTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.textBase};
`;

const CloseButton = styled.button`
  padding: 4px 8px;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;
  font-size: 14px;

  &:hover {
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const Content = styled.div`
  flex: 1;
  padding: 12px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
`;

const Section = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const SectionTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: ${({ theme }) => theme.colors.textDim};
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const ScopeLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

const PresenceList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
`;

const PresenceChip = styled.div<{ $online: boolean }>`
  padding: 4px 8px;
  border-radius: 999px;
  border: 1px solid ${({ theme, $online }) =>
    $online ? theme.colors.gold : theme.colors.borderSubtle};
  background: ${({ theme, $online }) =>
    $online ? theme.colors.gold + '1a' : theme.colors.bgVoid};
  color: ${({ theme, $online }) =>
    $online ? theme.colors.gold : theme.colors.textMuted};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
`;

const CommentList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const CommentCard = styled.div<{ $resolved: boolean }>`
  padding: 10px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme, $resolved }) =>
    $resolved ? theme.colors.bgVoid : theme.colors.bgRaised};
  opacity: ${({ $resolved }) => ($resolved ? 0.7 : 1)};
`;

const CommentMeta = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
`;

const CommentBody = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBase};
  line-height: 1.4;
  white-space: pre-wrap;
`;

const ReplyList = styled.div`
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const ReplyCard = styled.div`
  padding: 6px 8px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  background: ${({ theme }) => theme.colors.bgBase};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const ReplyBody = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textBase};
`;

const ReplyMeta = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
  margin-top: 4px;
`;

const Input = styled.textarea`
  width: 100%;
  min-height: 64px;
  padding: 8px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
  color: ${({ theme }) => theme.colors.textBase};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  resize: vertical;
`;

const ButtonRow = styled.div`
  display: flex;
  gap: 8px;
`;

const ActionButton = styled.button<{ $primary?: boolean }>`
  flex: 1;
  padding: 6px 10px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  text-transform: uppercase;
  letter-spacing: 0.06em;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  border: 1px solid ${({ theme, $primary }) =>
    $primary ? theme.colors.gold : theme.colors.borderSubtle};
  background: ${({ theme, $primary }) =>
    $primary ? theme.colors.gold : 'transparent'};
  color: ${({ theme, $primary }) =>
    $primary ? theme.colors.bgVoid : theme.colors.textDim};
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

const SmallButton = styled.button`
  padding: 4px 6px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
  color: ${({ theme }) => theme.colors.textMuted};
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const EmptyState = styled.div`
  padding: 10px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  border: 1px dashed ${({ theme }) => theme.colors.borderSubtle};
  color: ${({ theme }) => theme.colors.textMuted};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
`;

function formatUserId(userId: string): string {
  if (userId.length <= 10) return userId;
  return `${userId.slice(0, 6)}...${userId.slice(-4)}`;
}

export function ForgeCollaborationPanel({
  projectName,
  comments,
  presence,
  isLoadingComments,
  isLoadingPresence,
  onCreateComment,
  onAddReply,
  onToggleResolved,
  onRefreshComments,
  onClose,
}: ForgeCollaborationPanelProps) {
  const [draft, setDraft] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [showResolved, setShowResolved] = useState(false);

  const visibleComments = useMemo(
    () => comments.filter((comment) => (showResolved ? true : !comment.resolved)),
    [comments, showResolved]
  );

  const sortedPresence = useMemo(() => {
    return [...presence].sort((a, b) => {
      if (a.status === b.status) return a.user_id.localeCompare(b.user_id);
      return a.status === 'online' ? -1 : 1;
    });
  }, [presence]);

  const handleSubmit = () => {
    const next = draft.trim();
    if (!next) return;
    onCreateComment(next);
    setDraft('');
  };

  const handleReply = (commentId: string) => {
    const next = (replyDrafts[commentId] ?? '').trim();
    if (!next) return;
    onAddReply(commentId, next);
    setReplyDrafts((prev) => ({ ...prev, [commentId]: '' }));
  };

  return (
    <Panel>
      <PanelHeader>
        <PanelTitle>Collaboration</PanelTitle>
        <CloseButton onClick={onClose}>x</CloseButton>
      </PanelHeader>

      <Content>
        <Section>
          <SectionTitle>
            Presence <ScopeLabel>{projectName ?? 'No project'}</ScopeLabel>
          </SectionTitle>
          {isLoadingPresence ? (
            <EmptyState>Loading presence...</EmptyState>
          ) : sortedPresence.length === 0 ? (
            <EmptyState>No one is active yet.</EmptyState>
          ) : (
            <PresenceList>
              {sortedPresence.map((entry) => (
                <PresenceChip key={entry.user_id} $online={entry.status === 'online'}>
                  {entry.display_name ?? formatUserId(entry.user_id)}
                </PresenceChip>
              ))}
            </PresenceList>
          )}
        </Section>

        <Section>
          <SectionTitle>Comments</SectionTitle>
          <Input
            placeholder="Leave a note for collaborators..."
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <ButtonRow>
            <ActionButton $primary onClick={handleSubmit} disabled={!draft.trim()}>
              Post
            </ActionButton>
            <ActionButton onClick={onRefreshComments}>Refresh</ActionButton>
          </ButtonRow>
          <ButtonRow>
            <SmallButton onClick={() => setShowResolved((prev) => !prev)}>
              {showResolved ? 'Hide Resolved' : 'Show Resolved'}
            </SmallButton>
          </ButtonRow>
          {isLoadingComments ? (
            <EmptyState>Loading comments...</EmptyState>
          ) : visibleComments.length === 0 ? (
            <EmptyState>No comments yet.</EmptyState>
          ) : (
            <CommentList>
              {visibleComments.map((comment) => (
                <CommentCard key={comment.id} $resolved={comment.resolved}>
                  <CommentMeta>
                    <span>{formatUserId(comment.created_by)}</span>
                    <SmallButton onClick={() => onToggleResolved(comment.id, !comment.resolved)}>
                      {comment.resolved ? 'Reopen' : 'Resolve'}
                    </SmallButton>
                  </CommentMeta>
                  <CommentBody>{comment.messages[0]?.body ?? ''}</CommentBody>
                  <ReplyList>
                    {comment.messages.slice(1).map((message) => (
                      <ReplyCard key={message.id}>
                        <ReplyBody>{message.body}</ReplyBody>
                        <ReplyMeta>{formatUserId(message.user_id)}</ReplyMeta>
                      </ReplyCard>
                    ))}
                  </ReplyList>
                  <Input
                    placeholder="Reply..."
                    value={replyDrafts[comment.id] ?? ''}
                    onChange={(event) =>
                      setReplyDrafts((prev) => ({ ...prev, [comment.id]: event.target.value }))
                    }
                  />
                  <ButtonRow>
                    <ActionButton onClick={() => handleReply(comment.id)} disabled={!replyDrafts[comment.id]?.trim()}>
                      Reply
                    </ActionButton>
                  </ButtonRow>
                </CommentCard>
              ))}
            </CommentList>
          )}
        </Section>
      </Content>
    </Panel>
  );
}
