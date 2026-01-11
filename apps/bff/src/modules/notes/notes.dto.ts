/**
 * Notes module DTOs.
 * Type definitions and Elysia validation schemas for notes API.
 */
import { t } from "elysia";

// ─────────────────────────────────────────────────────────────
// Type definitions
// ─────────────────────────────────────────────────────────────

export type NoteType = "lecture" | "mission" | "concept" | "general";
export type NoteLinkKind = "wikilink" | "tag" | "concept" | "citation";

export interface NoteDto {
  id: string;
  userId: string;
  title: string;
  slug: string | null;
  contentJson: unknown; // BlockNote document array
  lectureId: string | null;
  missionId: string | null;
  topicId: string | null;
  objectiveId: string | null;
  noteType: NoteType;
  pinned: boolean;
  color: string | null;
  icon: string | null;
  isArchived: boolean;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NoteLinkDto {
  id: string;
  sourceNoteId: string;
  targetNoteId: string;
  kind: NoteLinkKind;
  anchor: string | null;
  blockId: string | null;
  createdAt: Date;
}

export interface BacklinkDto {
  sourceNoteId: string;
  sourceNoteTitle: string;
  sourceNoteSlug: string | null;
  kind: NoteLinkKind;
  anchor: string | null;
}

export interface NoteWithLinksDto extends NoteDto {
  outgoingLinks: NoteLinkDto[];
  backlinks: BacklinkDto[];
}

export interface CreateNoteInput {
  title: string;
  slug?: string;
  contentJson: unknown;
  lectureId?: string;
  missionId?: string;
  topicId?: string;
  objectiveId?: string;
  noteType?: NoteType;
  pinned?: boolean;
  color?: string;
  icon?: string;
}

export interface UpdateNoteInput {
  title?: string;
  slug?: string;
  contentJson?: unknown;
  lectureId?: string;
  missionId?: string;
  topicId?: string;
  objectiveId?: string;
  noteType?: NoteType;
  pinned?: boolean;
  color?: string;
  icon?: string;
}

// ─────────────────────────────────────────────────────────────
// Elysia validation schemas
// ─────────────────────────────────────────────────────────────

export const NoteTypeSchema = t.Union([
  t.Literal("lecture"),
  t.Literal("mission"),
  t.Literal("concept"),
  t.Literal("general"),
]);

export const CreateNoteSchema = t.Object({
  title: t.String({ minLength: 1, maxLength: 500 }),
  slug: t.Optional(t.String({ maxLength: 200 })),
  contentJson: t.Unknown(), // BlockNote JSON
  lectureId: t.Optional(t.String()),
  missionId: t.Optional(t.String()),
  topicId: t.Optional(t.String()),
  objectiveId: t.Optional(t.String()),
  noteType: t.Optional(NoteTypeSchema),
  pinned: t.Optional(t.Boolean()),
  color: t.Optional(t.String({ maxLength: 20 })),
  icon: t.Optional(t.String({ maxLength: 50 })),
});

export const UpdateNoteSchema = t.Object({
  title: t.Optional(t.String({ minLength: 1, maxLength: 500 })),
  slug: t.Optional(t.String({ maxLength: 200 })),
  contentJson: t.Optional(t.Unknown()),
  lectureId: t.Optional(t.String()),
  missionId: t.Optional(t.String()),
  topicId: t.Optional(t.String()),
  objectiveId: t.Optional(t.String()),
  noteType: t.Optional(NoteTypeSchema),
  pinned: t.Optional(t.Boolean()),
  color: t.Optional(t.String({ maxLength: 20 })),
  icon: t.Optional(t.String({ maxLength: 50 })),
});

export const ListNotesQuerySchema = t.Object({
  noteType: t.Optional(NoteTypeSchema),
  missionId: t.Optional(t.String()),
  topicId: t.Optional(t.String()),
  lectureId: t.Optional(t.String()),
  pinned: t.Optional(t.Boolean()),
  includeArchived: t.Optional(t.Boolean()),
  search: t.Optional(t.String()),
  page: t.Optional(t.Number({ minimum: 1 })),
  pageSize: t.Optional(t.Number({ minimum: 1, maximum: 100 })),
});

export const NoteIdParamSchema = t.Object({
  id: t.String(),
});

export const NoteSlugParamSchema = t.Object({
  slug: t.String(),
});
