'use client';

import { useMemo, useState, useEffect } from 'react';
import styled from 'styled-components';
import type { CanonProject, Document } from './types';
import type { CommentAnchor, CommentThread, PresenceEntry } from '../../../lib/api/collaboration';

interface CanonCollaborationPanelProps {
  project: CanonProject | null;
  document: Document | null;
  comments: CommentThread[];
  presence: PresenceEntry[];
  isLoadingComments: boolean;
  isLoadingPresence: boolean;
  anchor: CommentAnchor | null;
  anchorDocumentId: string | null;
  onCreateComment: (body: string, anchor?: CommentAnchor | null) => void;
  onAddReply: (commentId: string, body: string) => void;
  onToggleResolved: (commentId: string, resolved: boolean) => void;
  onRefreshComments: () => void;
  onClearAnchor: () => void;
  onClose: () => void;
}

const Panel = styled.aside`
  width: 340px;
  max-width: 90vw;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgSurface};
  border-left: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  display: flex;
  flex-direction: column;
  box-shadow: -8px 0 24px rgba(0, 0, 0, 0.35);
`;

const Header = styled.div`
  padding: 14px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Title = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.gold};
`;

const CloseButton = styled.button`
  font-size: 16px;
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textMuted};
  cursor: pointer;

  &:hover {
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const Content = styled.div`
  flex: 1;
  overflow-y: auto;
`;

const Section = styled.section`
  padding: 16px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const SectionTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textDim};
  margin-bottom: 10px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
`;

const ScopeLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

const PresenceGrid = styled.div`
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
  display: inline-flex;
  align-items: center;
  gap: 6px;
`;

const Dot = styled.span<{ $online: boolean }>`
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: ${({ theme, $online }) =>
    $online ? theme.colors.gold : theme.colors.borderSubtle};
`;

const CommentList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const CommentCard = styled.div<{ $resolved: boolean }>`
  padding: 10px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme, $resolved }) =>
    $resolved ? theme.colors.bgVoid : theme.colors.bgRaised};
  opacity: ${({ $resolved }) => ($resolved ? 0.7 : 1)};
`;

const CommentHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
`;

const CommentMeta = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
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
  background: ${({ theme }) => theme.colors.bgBase};
  color: ${({ theme }) => theme.colors.textBase};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  resize: vertical;
`;

const ButtonRow = styled.div`
  display: flex;
  gap: 8px;
  margin-top: 8px;
`;

const ActionButton = styled.button<{ $primary?: boolean }>`
  flex: 1;
  padding: 6px 10px;
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  letter-spacing: 0.08em;
  text-transform: uppercase;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  border: 1px solid ${({ theme, $primary }) =>
    $primary ? theme.colors.gold : theme.colors.borderSubtle};
  background: ${({ theme, $primary }) =>
    $primary ? theme.colors.gold : 'transparent'};
  color: ${({ theme, $primary }) =>
    $primary ? theme.colors.bgVoid : theme.colors.textDim};
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

const SmallButton = styled.button`
  padding: 4px 8px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
  color: ${({ theme }) => theme.colors.textMuted};
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const EmptyState = styled.div`
  padding: 12px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  border: 1px dashed ${({ theme }) => theme.colors.borderSubtle};
  color: ${({ theme }) => theme.colors.textMuted};
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
`;

const AnchorCard = styled.div`
  padding: 10px;
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  border: 1px dashed ${({ theme }) => theme.colors.borderSubtle};
  background: ${({ theme }) => theme.colors.bgVoid};
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const AnchorExcerpt = styled.div`
  font-family: ${({ theme }) => theme.fonts.body};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textBase};
  line-height: 1.4;
`;

const AnchorMeta = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

function formatUserId(userId: string): string {
  if (userId.length <= 10) return userId;
  return `${userId.slice(0, 6)}...${userId.slice(-4)}`;
}

function formatAnchorText(text: string | undefined): string {
  if (!text) return 'Selection attached';
  const trimmed = text.trim();
  if (trimmed.length <= 140) return trimmed;
  return `${trimmed.slice(0, 140).trimEnd()}...`;
}

export function CanonCollaborationPanel({
  project,
  document,
  comments,
  presence,
  isLoadingComments,
  isLoadingPresence,
  anchor,
  anchorDocumentId,
  onCreateComment,
  onAddReply,
  onToggleResolved,
  onRefreshComments,
  onClearAnchor,
  onClose,
}: CanonCollaborationPanelProps) {
  const [draft, setDraft] = useState('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [showResolved, setShowResolved] = useState(false);
  const [includeAnchor, setIncludeAnchor] = useState(true);

  const visibleComments = useMemo(
    () => comments.filter((comment) => (showResolved ? true : !comment.resolved)),
    [comments, showResolved]
  );

  useEffect(() => {
    if (anchor) {
      setIncludeAnchor(true);
    }
  }, [anchor]);

  const handleSubmit = () => {
    const next = draft.trim();
    if (!next) return;
    onCreateComment(next, includeAnchor ? anchor : undefined);
    setDraft('');
  };

  const handleReply = (commentId: string) => {
    const next = (replyDrafts[commentId] ?? '').trim();
    if (!next) return;
    onAddReply(commentId, next);
    setReplyDrafts((prev) => ({ ...prev, [commentId]: '' }));
  };

  const sortedPresence = useMemo(() => {
    return [...presence].sort((a, b) => {
      if (a.status === b.status) {
        return a.user_id.localeCompare(b.user_id);
      }
      return a.status === 'online' ? -1 : 1;
    });
  }, [presence]);

  return (
    <Panel>
      <Header>
        <Title>Collaboration</Title>
        <CloseButton onClick={onClose}>x</CloseButton>
      </Header>

      <Content>
        <Section>
          <SectionTitle>
            Presence
            <ScopeLabel>
              {project ? project.name : 'No project'}
            </ScopeLabel>
          </SectionTitle>
          {isLoadingPresence ? (
            <EmptyState>Loading presence...</EmptyState>
          ) : sortedPresence.length === 0 ? (
            <EmptyState>No one is active yet.</EmptyState>
          ) : (
            <PresenceGrid>
              {sortedPresence.map((entry) => (
                <PresenceChip key={entry.user_id} $online={entry.status === 'online'}>
                  <Dot $online={entry.status === 'online'} />
                  {entry.display_name ?? formatUserId(entry.user_id)}
                </PresenceChip>
              ))}
            </PresenceGrid>
          )}
        </Section>

        <Section>
          <SectionTitle>
            Comments
            <ScopeLabel>
              {document ? `Doc: ${document.name}` : 'Project-wide'}
            </ScopeLabel>
          </SectionTitle>

          {anchor ? (
            <AnchorCard>
              <AnchorExcerpt>{formatAnchorText(anchor.text)}</AnchorExcerpt>
              <AnchorMeta>
                {document && anchorDocumentId === document.id
                  ? `Anchor in ${document.name}`
                  : 'Anchor attached'}
                {` - ${anchor.start}-${anchor.end}`}
              </AnchorMeta>
              <ButtonRow>
                <SmallButton onClick={() => setIncludeAnchor((prev) => !prev)}>
                  {includeAnchor ? 'Attached' : 'Detached'}
                </SmallButton>
                <SmallButton onClick={onClearAnchor}>Clear</SmallButton>
              </ButtonRow>
            </AnchorCard>
          ) : (
            <EmptyState>Highlight text in the document to attach an anchor.</EmptyState>
          )}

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
                  <CommentHeader>
                    <CommentMeta>{formatUserId(comment.created_by)}</CommentMeta>
                    <SmallButton onClick={() => onToggleResolved(comment.id, !comment.resolved)}>
                      {comment.resolved ? 'Reopen' : 'Resolve'}
                    </SmallButton>
                  </CommentHeader>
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
