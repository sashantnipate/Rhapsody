# Next.js template

This is a Next.js template with shadcn/ui.

## Authentication

Authentication is not configured. The home page is public. Convex Auth has not
been added yet.

### Manual testing

Testing is performed manually by the project owner. Do not add or run automated
tests unless explicitly requested.

1. Visit `/` and confirm the home page opens without a sign-in redirect.
2. Confirm the page renders and the theme toggle still works.
3. Confirm `/sign-in` and `/sign-up` return a not-found page.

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
