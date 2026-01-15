/**
 * Notes module service.
 * Business logic for notes and wiki-style links.
 */
import { notesRepository } from "./notes.repository";
import { NotFoundError, ForbiddenError } from "../../core/errors";
import type {
  CreateNoteInput,
  UpdateNoteInput,
  NoteType,
  NoteLinkKind,
  BacklinkDto,
  NoteWithLinksDto,
} from "./notes.dto";
import type { PaginationParams } from "../../core/types";

// ─────────────────────────────────────────────────────────────
// Service interfaces
// ─────────────────────────────────────────────────────────────

interface ListNotesParams extends PaginationParams {
  userId: string;
  noteType?: NoteType;
  missionId?: string;
  topicId?: string;
  lectureId?: string;
  pinned?: boolean;
  includeArchived?: boolean;
  search?: string;
}

interface WikiLinkRef {
  targetSlug: string;
  anchor: string;
  blockId?: string;
}

// ─────────────────────────────────────────────────────────────
// Service
// ─────────────────────────────────────────────────────────────

export const notesService = {
  /**
   * List notes for a user with pagination and filters.
   */
  async listNotes(params: ListNotesParams) {
    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const skip = (page - 1) * pageSize;

    const [data, total] = await Promise.all([
      notesRepository.findMany({
        userId: params.userId,
        noteType: params.noteType,
        missionId: params.missionId,
        topicId: params.topicId,
        lectureId: params.lectureId,
        pinned: params.pinned,
        includeArchived: params.includeArchived,
        search: params.search,
        skip,
        take: pageSize,
      }),
      notesRepository.count({
        userId: params.userId,
        noteType: params.noteType,
        missionId: params.missionId,
        topicId: params.topicId,
        lectureId: params.lectureId,
        pinned: params.pinned,
        includeArchived: params.includeArchived,
        search: params.search,
      }),
    ]);

    return { data, total };
  },

  /**
   * Get a note by ID with backlinks.
   */
  async getNote(noteId: string, userId: string): Promise<NoteWithLinksDto> {
    const note = await notesRepository.findById(noteId);

    if (!note) {
      throw new NotFoundError("Note", noteId);
    }

    // Verify ownership
    if (note.userId !== userId) {
      throw new ForbiddenError("You don't have access to this note");
    }

    // Transform to DTO with backlinks
    const backlinks: BacklinkDto[] = note.incomingLinks.map((link) => ({
      sourceNoteId: link.sourceNoteId,
      sourceNoteTitle: link.sourceNote.title,
      sourceNoteSlug: link.sourceNote.slug,
      kind: link.kind as NoteLinkKind,
      anchor: link.anchor,
    }));

    // Transform outgoing links to DTO
    const outgoingLinks = note.outgoingLinks.map((link) => ({
      id: link.id,
      sourceNoteId: link.sourceNoteId,
      targetNoteId: link.targetNoteId,
      kind: link.kind as NoteLinkKind,
      anchor: link.anchor,
      blockId: link.blockId,
      createdAt: link.createdAt,
    }));

    return {
      id: note.id,
      userId: note.userId,
      title: note.title,
      slug: note.slug,
      contentJson: note.contentJson,
      lectureId: note.lectureId,
      missionId: note.missionId,
      topicId: note.topicId,
      objectiveId: note.objectiveId,
      noteType: note.noteType as NoteType,
      pinned: note.pinned,
      color: note.color,
      icon: note.icon,
      isArchived: note.isArchived,
      archivedAt: note.archivedAt,
      createdAt: note.createdAt,
      updatedAt: note.updatedAt,
      outgoingLinks,
      backlinks,
    };
  },

  /**
   * Get a note by slug.
   */
  async getNoteBySlug(userId: string, slug: string): Promise<NoteWithLinksDto> {
    const note = await notesRepository.findBySlug(userId, slug);

    if (!note) {
      throw new NotFoundError("Note", slug);
    }

    // Transform to DTO with backlinks
    const backlinks: BacklinkDto[] = note.incomingLinks.map((link) => ({
      sourceNoteId: link.sourceNoteId,
      sourceNoteTitle: link.sourceNote.title,
      sourceNoteSlug: link.sourceNote.slug,
      kind: link.kind as NoteLinkKind,
      anchor: link.anchor,
    }));

    // Transform outgoing links to DTO
    const outgoingLinks = note.outgoingLinks.map((link) => ({
      id: link.id,
      sourceNoteId: link.sourceNoteId,
      targetNoteId: link.targetNoteId,
      kind: link.kind as NoteLinkKind,
      anchor: link.anchor,
      blockId: link.blockId,
      createdAt: link.createdAt,
    }));

    return {
      id: note.id,
      userId: note.userId,
      title: note.title,
      slug: note.slug,
      contentJson: note.contentJson,
      lectureId: note.lectureId,
      missionId: note.missionId,
      topicId: note.topicId,
      objectiveId: note.objectiveId,
      noteType: note.noteType as NoteType,
      pinned: note.pinned,
      color: note.color,
      icon: note.icon,
      isArchived: note.isArchived,
      archivedAt: note.archivedAt,
      createdAt: note.createdAt,
      updatedAt: note.updatedAt,
      outgoingLinks,
      backlinks,
    };
  },

  /**
   * Create a new note and extract wiki-links.
   */
  async createNote(userId: string, input: CreateNoteInput) {
    const note = await notesRepository.create(userId, input);

    // Extract and create wiki-links
    const wikiLinks = extractWikiLinks(input.contentJson);
    if (wikiLinks.length > 0) {
      await syncNoteLinks(userId, note.id, wikiLinks);
    }

    return note;
  },

  /**
   * Update an existing note.
   */
  async updateNote(noteId: string, userId: string, input: UpdateNoteInput) {
    // Verify ownership
    const existing = await notesRepository.findById(noteId);
    if (!existing) {
      throw new NotFoundError("Note", noteId);
    }
    if (existing.userId !== userId) {
      throw new ForbiddenError("You don't have access to this note");
    }

    const note = await notesRepository.update(noteId, input);

    // Re-sync wiki-links if content changed
    if (input.contentJson !== undefined) {
      const wikiLinks = extractWikiLinks(input.contentJson);
      await syncNoteLinks(userId, noteId, wikiLinks);
    }

    return note;
  },

  /**
   * Archive a note (soft delete).
   */
  async archiveNote(noteId: string, userId: string) {
    const existing = await notesRepository.findById(noteId);
    if (!existing) {
      throw new NotFoundError("Note", noteId);
    }
    if (existing.userId !== userId) {
      throw new ForbiddenError("You don't have access to this note");
    }

    return notesRepository.archive(noteId);
  },

  /**
   * Restore an archived note.
   */
  async restoreNote(noteId: string, userId: string) {
    const existing = await notesRepository.findById(noteId);
    if (!existing) {
      throw new NotFoundError("Note", noteId);
    }
    if (existing.userId !== userId) {
      throw new ForbiddenError("You don't have access to this note");
    }

    return notesRepository.restore(noteId);
  },

  /**
   * Permanently delete a note.
   */
  async deleteNote(noteId: string, userId: string) {
    const existing = await notesRepository.findById(noteId);
    if (!existing) {
      throw new NotFoundError("Note", noteId);
    }
    if (existing.userId !== userId) {
      throw new ForbiddenError("You don't have access to this note");
    }

    return notesRepository.delete(noteId);
  },

  /**
   * Get backlinks for a note.
   */
  async getBacklinks(noteId: string, userId: string): Promise<BacklinkDto[]> {
    const existing = await notesRepository.findById(noteId);
    if (!existing) {
      throw new NotFoundError("Note", noteId);
    }
    if (existing.userId !== userId) {
      throw new ForbiddenError("You don't have access to this note");
    }

    const links = await notesRepository.findBacklinks(noteId);
    return links.map((link) => ({
      sourceNoteId: link.sourceNoteId,
      sourceNoteTitle: link.sourceNote.title,
      sourceNoteSlug: link.sourceNote.slug,
      kind: link.kind as NoteLinkKind,
      anchor: link.anchor,
    }));
  },
};

// ─────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────

/**
 * Extract wiki-links from BlockNote content.
 * Looks for [[slug]] or [[slug|display text]] patterns.
 */
function extractWikiLinks(contentJson: unknown): WikiLinkRef[] {
  const links: WikiLinkRef[] = [];

  if (!Array.isArray(contentJson)) {
    return links;
  }

  function processBlock(block: unknown) {
    if (!block || typeof block !== "object") return;

    const b = block as Record<string, unknown>;

    // Check text content
    if (Array.isArray(b.content)) {
      for (const inline of b.content) {
        if (
          inline &&
          typeof inline === "object" &&
          "text" in inline &&
          typeof (inline as { text: unknown }).text === "string"
        ) {
          const text = (inline as { text: string }).text;
          const matches = text.matchAll(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g);
          for (const match of matches) {
            links.push({
              targetSlug: match[1].toLowerCase().replace(/\s+/g, "-"),
              anchor: match[0],
              blockId: typeof b.id === "string" ? b.id : undefined,
            });
          }
        }
      }
    }

    // Recurse into children
    if (Array.isArray(b.children)) {
      for (const child of b.children) {
        processBlock(child);
      }
    }
  }

  for (const block of contentJson) {
    processBlock(block);
  }

  return links;
}

/**
 * Sync wiki-links for a note.
 */
async function syncNoteLinks(
  userId: string,
  sourceNoteId: string,
  wikiLinks: WikiLinkRef[]
) {
  const linksToCreate: {
    sourceNoteId: string;
    targetNoteId: string;
    kind: NoteLinkKind;
    anchor?: string;
    blockId?: string;
  }[] = [];

  for (const link of wikiLinks) {
    // Try to resolve the target note
    const targetNote = await notesRepository.findBySlugForLinking(
      userId,
      link.targetSlug
    );

    if (targetNote) {
      linksToCreate.push({
        sourceNoteId,
        targetNoteId: targetNote.id,
        kind: "wikilink",
        anchor: link.anchor,
        blockId: link.blockId,
      });
    }
    // If target doesn't exist, we could auto-create a stub note here
    // For now, we just skip unresolved links
  }

  // Sync all links in a transaction
  if (linksToCreate.length > 0) {
    await notesRepository.syncLinks(sourceNoteId, linksToCreate);
  } else {
    // Clear old links if no new ones
    await notesRepository.deleteOutgoingLinks(sourceNoteId);
  }
}

