import { describe, expect, it } from "bun:test";
import { ForbiddenError } from "../../../core/errors";
import { workspacesRepository } from "../workspaces.repository";
import { workspacesService } from "../workspaces.service";

describe("workspaces access control", () => {
  it("rejects access for non-collaborators", async () => {
    const ownerId = "user-owner";
    const otherUserId = "user-other";

    const workspace = await workspacesRepository.createWorkspace({
      name: "Access Control Workspace",
      owner_id: ownerId,
    });

    await expect(workspacesService.getWorkspace(workspace.id, otherUserId)).rejects.toThrow(
      ForbiddenError
    );
  });
});
