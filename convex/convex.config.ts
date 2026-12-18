import migrations from "@convex-dev/migrations/convex.config.js"
import { defineApp } from "convex/server"
import { v } from "convex/values"

const app = defineApp({
  env: {
    CLERK_JWT_ISSUER_DOMAIN: v.string(),
    BACKGROUND_URL: v.optional(v.string()),
    MODAL_KEY: v.optional(v.string()),
    MODAL_SECRET: v.optional(v.string()),
    R2_ACCOUNT_ID: v.optional(v.string()),
    R2_ACCESS_KEY_ID: v.optional(v.string()),
    R2_SECRET_ACCESS_KEY: v.optional(v.string()),
    R2_BUCKET_NAME: v.optional(v.string()),
    TRELLIS_URL: v.optional(v.string()),
    TRELLIS_CALLBACK_SECRET: v.optional(v.string()),
  },
})
app.use(migrations)
export default app
