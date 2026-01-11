/**
 * Notes module routes.
 * HTTP endpoints for note CRUD and backlink operations.
 */
import { Elysia, t } from "elysia";
import { requireAuth } from "../../core/auth";
import { paginate, success } from "../../core/types";
import { notesService } from "./notes.service";
import {
  CreateNoteSchema,
  UpdateNoteSchema,
  ListNotesQuerySchema,
  NoteIdParamSchema,
  NoteSlugParamSchema,
} from "./notes.dto";

export const notesRoutes = new Elysia({
  name: "notes-routes",
  prefix: "/notes",
})
  .use(requireAuth)

  // ─────────────────────────────────────────────────────────────
  // List Notes
  // ─────────────────────────────────────────────────────────────

  .get(
    "/",
    async ({ query, user }) => {
      const { data, total } = await notesService.listNotes({
        userId: user.id,
        noteType: query.noteType,
        missionId: query.missionId,
        topicId: query.topicId,
        lectureId: query.lectureId,
        pinned: query.pinned,
        includeArchived: query.includeArchived,
        search: query.search,
        page: query.page ?? 1,
        pageSize: query.pageSize ?? 20,
      });
      return paginate(data, total, query.page ?? 1, query.pageSize ?? 20);
    },
    {
      query: ListNotesQuerySchema,
      detail: {
        tags: ["notes"],
        summary: "List notes",
        description:
          "Returns paginated list of user's notes with optional filters",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Create Note
  // ─────────────────────────────────────────────────────────────

  .post(
    "/",
    async ({ body, user }) => {
      const note = await notesService.createNote(user.id, body);
      return success(note);
    },
    {
      body: CreateNoteSchema,
      detail: {
        tags: ["notes"],
        summary: "Create note",
        description: "Create a new note with BlockNote content",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Get Note by ID
  // ─────────────────────────────────────────────────────────────

  .get(
    "/:id",
    async ({ params, user }) => {
      const note = await notesService.getNote(params.id, user.id);
      return success(note);
    },
    {
      params: NoteIdParamSchema,
      detail: {
        tags: ["notes"],
        summary: "Get note",
        description: "Returns a single note with backlinks",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Get Note by Slug
  // ─────────────────────────────────────────────────────────────

  .get(
    "/by-slug/:slug",
    async ({ params, user }) => {
      const note = await notesService.getNoteBySlug(user.id, params.slug);
      return success(note);
    },
    {
      params: NoteSlugParamSchema,
      detail: {
        tags: ["notes"],
        summary: "Get note by slug",
        description: "Resolve a note by its URL slug",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Update Note
  // ─────────────────────────────────────────────────────────────

  .put(
    "/:id",
    async ({ params, body, user }) => {
      const note = await notesService.updateNote(params.id, user.id, body);
      return success(note);
    },
    {
      params: NoteIdParamSchema,
      body: UpdateNoteSchema,
      detail: {
        tags: ["notes"],
        summary: "Update note",
        description: "Update a note's content or metadata",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Archive Note
  // ─────────────────────────────────────────────────────────────

  .post(
    "/:id/archive",
    async ({ params, user }) => {
      const note = await notesService.archiveNote(params.id, user.id);
      return success(note);
    },
    {
      params: NoteIdParamSchema,
      detail: {
        tags: ["notes"],
        summary: "Archive note",
        description: "Soft-delete a note (can be restored)",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Restore Note
  // ─────────────────────────────────────────────────────────────

  .post(
    "/:id/restore",
    async ({ params, user }) => {
      const note = await notesService.restoreNote(params.id, user.id);
      return success(note);
    },
    {
      params: NoteIdParamSchema,
      detail: {
        tags: ["notes"],
        summary: "Restore note",
        description: "Restore an archived note",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Delete Note (Permanent)
  // ─────────────────────────────────────────────────────────────

  .delete(
    "/:id",
    async ({ params, user }) => {
      await notesService.deleteNote(params.id, user.id);
      return success({ deleted: true });
    },
    {
      params: NoteIdParamSchema,
      detail: {
        tags: ["notes"],
        summary: "Delete note",
        description: "Permanently delete a note",
      },
    }
  )

  // ─────────────────────────────────────────────────────────────
  // Get Backlinks
  // ─────────────────────────────────────────────────────────────

  .get(
    "/:id/backlinks",
    async ({ params, user }) => {
      const backlinks = await notesService.getBacklinks(params.id, user.id);
      return success(backlinks);
    },
    {
      params: NoteIdParamSchema,
      detail: {
        tags: ["notes"],
        summary: "Get backlinks",
        description: "Get all notes that link to this note",
      },
    }
  );
