import { Migrations } from "@convex-dev/migrations"

import { getWorkspaceImageKey } from "../shared/workspace"
import { components } from "./_generated/api"
import { internalMutation } from "./_generated/server"

const migrations = new Migrations(components.migrations, { internalMutation })

// Deploy with the old optional key fields/statuses still allowed, run this to
// completion, then deploy the tightened schema. Already migrated rows are no-ops.
export const removeWorkspaceKeys = migrations.define({
  table: "workspaces",
  migrateOne: async (ctx, workspace) => {
    if (!("imageKey" in workspace) && !("modelKey" in workspace)) return

    const imageKey = "imageKey" in workspace ? workspace.imageKey : undefined
    const modelKey = "modelKey" in workspace ? workspace.modelKey : undefined
    if (modelKey) {
      throw new Error("Migrate the existing model before removing its key.")
    }
    if (imageKey && imageKey !== getWorkspaceImageKey(workspace._id)) {
      throw new Error("Move the existing image to its canonical path first.")
    }
    if (!imageKey && ["generating", "completed"].includes(workspace.status)) {
      throw new Error(
        "Confirm image availability before migrating this workspace."
      )
    }

    const patch = {
      imageKey: undefined,
      modelKey: undefined,
      status: imageKey ? ("image_ready" as const) : workspace.status,
      errorMessage: imageKey ? undefined : workspace.errorMessage,
    }
    await ctx.db.patch("workspaces", workspace._id, patch)
  },
})
