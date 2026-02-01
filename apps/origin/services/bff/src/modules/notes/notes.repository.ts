/**
 * Notes module repository.
 * Database operations for notes and note links.
 */
import { db } from "../../core/db";
import type {
  CreateNoteInput,
  UpdateNoteInput,
  NoteType,
  NoteLinkKind,
} from "./notes.dto";

// ─────────────────────────────────────────────────────────────
// Query interfaces
// ─────────────────────────────────────────────────────────────

interface FindNotesParams {
  userId: string;
  noteType?: NoteType;
  missionId?: string;
  topicId?: string;
  lectureId?: string;
  pinned?: boolean;
  includeArchived?: boolean;
  search?: string;
  skip?: number;
  take?: number;
}

interface CountNotesParams {
  userId: string;
  noteType?: NoteType;
  missionId?: string;
  topicId?: string;
  lectureId?: string;
  pinned?: boolean;
  includeArchived?: boolean;
  search?: string;
}

interface CreateNoteLinkParams {
  sourceNoteId: string;
  targetNoteId: string;
  kind: NoteLinkKind;
  anchor?: string;
  blockId?: string;
}

// ─────────────────────────────────────────────────────────────
// Repository
// ─────────────────────────────────────────────────────────────

export const notesRepository = {
  // ─────────────────────────────────────────────────────────────
  // Notes CRUD
  // ─────────────────────────────────────────────────────────────

  /**
   * Find multiple notes for a user with filters.
   */
  async findMany(params: FindNotesParams) {
    const where = buildNotesWhereClause(params);

    return db.note.findMany({
      where,
      skip: params.skip,
      take: params.take,
      orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }],
    });
  },

  /**
   * Count notes matching filters.
   */
  async count(params: CountNotesParams) {
    const where = buildNotesWhereClause(params);
    return db.note.count({ where });
  },

  /**
   * Find a single note by ID.
   */
  async findById(id: string) {
    return db.note.findUnique({
      where: { id },
      include: {
        outgoingLinks: {
          include: {
            targetNote: {
              select: { id: true, title: true, slug: true },
            },
          },
        },
        incomingLinks: {
          include: {
            sourceNote: {
              select: { id: true, title: true, slug: true },
            },
          },
        },
      },
    });
  },

  /**
   * Find a note by slug for a user.
   */
  async findBySlug(userId: string, slug: string) {
    return db.note.findUnique({
      where: {
        userId_slug: { userId, slug },
      },
      include: {
        outgoingLinks: {
          include: {
            targetNote: {
              select: { id: true, title: true, slug: true },
            },
          },
        },
        incomingLinks: {
          include: {
            sourceNote: {
              select: { id: true, title: true, slug: true },
            },
          },
        },
      },
    });
  },

  /**
   * Create a new note.
   */
  async create(userId: string, data: CreateNoteInput) {
    return db.note.create({
      data: {
        userId,
        title: data.title,
        slug: data.slug ?? generateSlug(data.title),
        contentJson: data.contentJson as object,
        lectureId: data.lectureId,
        missionId: data.missionId,
        topicId: data.topicId,
        objectiveId: data.objectiveId,
        noteType: data.noteType ?? "general",
        pinned: data.pinned ?? false,
        color: data.color,
        icon: data.icon,
      },
    });
  },

  /**
   * Update an existing note.
   */
  async update(id: string, data: UpdateNoteInput) {
    // Build update object explicitly to handle types correctly
    const updateData: Parameters<typeof db.note.update>[0]["data"] = {};

    if (data.title !== undefined) updateData.title = data.title;
    if (data.slug !== undefined) updateData.slug = data.slug;
    if (data.contentJson !== undefined) updateData.contentJson = data.contentJson as object;
    if (data.lectureId !== undefined) updateData.lectureId = data.lectureId;
    if (data.missionId !== undefined) updateData.missionId = data.missionId;
    if (data.topicId !== undefined) updateData.topicId = data.topicId;
    if (data.objectiveId !== undefined) updateData.objectiveId = data.objectiveId;
    if (data.noteType !== undefined) updateData.noteType = data.noteType;
    if (data.pinned !== undefined) updateData.pinned = data.pinned;
    if (data.color !== undefined) updateData.color = data.color;
    if (data.icon !== undefined) updateData.icon = data.icon;

    return db.note.update({
      where: { id },
      data: updateData,
    });
  },

  /**
   * Soft delete a note (archive).
   */
  async archive(id: string) {
    return db.note.update({
      where: { id },
      data: {
        isArchived: true,
        archivedAt: new Date(),
      },
    });
  },

  /**
   * Restore an archived note.
   */
  async restore(id: string) {
    return db.note.update({
      where: { id },
      data: {
        isArchived: false,
        archivedAt: null,
      },
    });
  },

  /**
   * Permanently delete a note.
   */
  async delete(id: string) {
    return db.note.delete({ where: { id } });
  },

  // ─────────────────────────────────────────────────────────────
  // Note Links
  // ─────────────────────────────────────────────────────────────

  /**
   * Get all backlinks for a note.
   */
  async findBacklinks(noteId: string) {
    return db.noteLink.findMany({
      where: { targetNoteId: noteId },
      include: {
        sourceNote: {
          select: { id: true, title: true, slug: true },
        },
      },
    });
  },

  /**
   * Get all outgoing links from a note.
   */
  async findOutgoingLinks(noteId: string) {
    return db.noteLink.findMany({
      where: { sourceNoteId: noteId },
      include: {
        targetNote: {
          select: { id: true, title: true, slug: true },
        },
      },
    });
  },

  /**
   * Create a note link.
   */
  async createLink(data: CreateNoteLinkParams) {
    return db.noteLink.upsert({
      where: {
        sourceNoteId_targetNoteId_kind: {
          sourceNoteId: data.sourceNoteId,
          targetNoteId: data.targetNoteId,
          kind: data.kind,
        },
      },
      create: {
        sourceNoteId: data.sourceNoteId,
        targetNoteId: data.targetNoteId,
        kind: data.kind,
        anchor: data.anchor,
        blockId: data.blockId,
      },
      update: {
        anchor: data.anchor,
        blockId: data.blockId,
      },
    });
  },

  /**
   * Delete all outgoing links from a note.
   */
  async deleteOutgoingLinks(noteId: string) {
    return db.noteLink.deleteMany({
      where: { sourceNoteId: noteId },
    });
  },

  /**
   * Sync links for a note (delete old, create new).
   */
  async syncLinks(noteId: string, links: CreateNoteLinkParams[]) {
    await db.$transaction([
      db.noteLink.deleteMany({ where: { sourceNoteId: noteId } }),
      ...links.map((link) =>
        db.noteLink.create({
          data: {
            sourceNoteId: noteId,
            targetNoteId: link.targetNoteId,
            kind: link.kind,
            anchor: link.anchor,
            blockId: link.blockId,
          },
        })
      ),
    ]);
  },

  /**
   * Find note by slug to resolve wiki-links.
   */
  async findBySlugForLinking(userId: string, slug: string) {
    return db.note.findFirst({
      where: {
        userId,
        slug,
        isArchived: false,
      },
      select: { id: true, title: true, slug: true },
    });
  },
};

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────

function buildNotesWhereClause(params: FindNotesParams | CountNotesParams) {
  return {
    userId: params.userId,
    ...(params.noteType && { noteType: params.noteType }),
    ...(params.missionId && { missionId: params.missionId }),
    ...(params.topicId && { topicId: params.topicId }),
    ...(params.lectureId && { lectureId: params.lectureId }),
    ...(params.pinned !== undefined && { pinned: params.pinned }),
    ...(!params.includeArchived && { isArchived: false }),
    ...(params.search && {
      OR: [
        { title: { contains: params.search, mode: "insensitive" as const } },
        { slug: { contains: params.search, mode: "insensitive" as const } },
      ],
    }),
  };
}

/**
 * Generate a URL-friendly slug from a title.
 */
function generateSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 200);
}

