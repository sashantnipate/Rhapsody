# Next.js template

This is a Next.js template with shadcn/ui.

## Authentication

Clerk manages sign-in, sign-up, sessions, and sign-out. The right panel of
`/sign-in` and `/sign-up` contains Clerk's forms. The home page requires a Clerk
session and provides an account menu with sign-out.

`ClerkProvider` wraps `ConvexProviderWithClerk` in the root layout. Convex requests
use the Clerk JWT template named `convex`, with audience `convex`. The installed
Convex adapter also supports Clerk's native Convex integration when the session
token already has audience `convex`. The server-only
`getConvexToken()` helper in `lib/serverAuth.ts` supplies the same token for future
server-side Convex calls. Never use a Clerk user ID as a backend access token.

Development keys are stored in the ignored `.env.local` by the Clerk CLI. The
Convex deployment must have `CLERK_JWT_ISSUER_DOMAIN` set to the matching Clerk
Frontend API URL. Production needs its own Clerk instance, keys, and issuer.

Profiles are created or updated from verified token claims after Convex confirms
authentication. Each profile stores a required `clerkId` from the verified
identity's subject, plus optional `email` and `name` claims. Convex supplies `_id`
and `_creationTime`; use `_id` for ownership and billing relationships. Profile
images and token identifiers are not stored. When replacing Clerk, migrate the
login link while preserving the Convex `_id`; accounts are not automatically
linked by email.

### Connecting a development instance

1. Set `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`,
   `NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in`, and
   `NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up` in `.env.local`.
2. In Clerk, create a JWT template named `convex` using the Convex preset.
   Keep `aud` set to `convex` and include the `name` and `email`
   claims to populate profiles. Alternatively, activate Clerk's native Convex
   integration and map those profile claims on the session token.
3. Run `npx convex dev --once` to link a development deployment if the project
   is not linked yet. It supplies `CONVEX_DEPLOYMENT` and
   `NEXT_PUBLIC_CONVEX_URL` in `.env.local`. If it reports the required issuer
   variable is missing, continue with the next step, then rerun the command.
4. Set the issuer on that deployment using the Frontend API URL from the same
   Clerk instance:

   ```bash
   npx convex env set CLERK_JWT_ISSUER_DOMAIN https://your-instance.clerk.accounts.dev
   npx convex dev --once
   ```

5. Run `npm run dev` to start Next.js.

See the [Convex Clerk guide](https://docs.convex.dev/auth/clerk) and
[Clerk's Convex integration guide](https://clerk.com/docs/guides/development/integrations/databases/convex).

### Manual testing

Testing is performed manually by the project owner. Do not add or run automated
tests unless explicitly requested.

1. Visit `/` while signed out and confirm it redirects to `/sign-in`.
2. Sign up or sign in using the right panel and confirm you reach `/`.
3. Confirm the account menu appears and use it to sign out.
4. While signed in, confirm the Convex dashboard's `users` table contains your
   profile, including its `clerkId`. Reload and confirm it reuses the
   same row. Sign in with a second account and confirm it gets a separate row.

## Adding components

To add components to your app, run the following command:

```bash
npx shadcn@latest add button
```

This will place the ui components in the `components` directory.

## Using components

To use the components in your app, import them as follows:

```tsx
import { Button } from "@/components/ui/button";
```
