# Rhapsody

**Turn a single image into a textured 3D model.** Rhapsody removes the background, generates a mesh, and lets you inspect the result in your browser. Download a GLB file or send someone a link to explore the model themselves.

[![Rhapsody workspace showing a glass bottle, a storefront, and a robot rotating beside their reference images](video/preview.gif)](video/Rhapsody-showcase.mp4)

**[Watch the full showcase · 59 seconds](video/Rhapsody-showcase.mp4)** · [How it works](#how-it-works) · [Run locally](#run-locally) · [Set up generation](#set-up-generation) · [Credits](#references-and-acknowledgments)

## From image to 3D

```mermaid
flowchart LR
    A[Reference image] --> B[BiRefNet]
    B -->|Transparent PNG| C[TRELLIS.2]
    C -->|Textured GLB| D[3D viewer]
    D --> E[Download]
    D --> F[Share a link]
```

1. **Upload a reference.** Choose one image up to 10 MB. BiRefNet isolates the subject and saves a transparent PNG in your workspace.
2. **Choose the level of detail.** Start with Draft, Standard, or High Quality. Fine-tune the seed, target triangle count, and texture size before generating.
3. **Inspect the result.** Rotate the model in the Three.js viewer. Adjust lighting, exposure, tint, roughness, and metalness to see how the surface responds.
4. **Save or share.** Revisit earlier generations in the workspace, download a GLB, or create a public viewer link. Set an expiration or revoke access later.

| Preset | Generation resolution | Texture size |
| --- | ---: | ---: |
| Draft | 512 | 1,024 px |
| Standard | 1,024 | 2,048 px |
| High Quality | 1,536 | 4,096 px |

Generation resolution controls spatial detail. Texture size controls the pixel dimensions of the exported texture. The mesh simplification target ranges from 100,000 to 500,000 triangles.

## How it works

The [Next.js workspace](features/workspace) uses React, TypeScript, Tailwind CSS, and shadcn/ui. Clerk handles sign-in. [Convex](convex/schema.ts) links each user to their workspaces, generated models, and share links, and sends job updates to the viewer.

### What happens when you click Generate?

The [background removal worker](services/background_removal) has already saved the isolated subject in Cloudflare R2. Each new generation can reuse that image with a different seed, resolution, or texture size.

```mermaid
sequenceDiagram
    participant UI as Workspace
    participant C as Convex
    participant M as Modal / TRELLIS.2
    participant R as Cloudflare R2
    UI->>C: Request a model with selected settings
    C->>M: Submit generation job
    M-->>C: Return job ID
    M->>C: Claim job
    C-->>UI: Show running status
    M->>R: Read input.png
    R-->>M: Return isolated subject
    M->>M: Generate mesh and bake textures
    M->>R: Save model.glb
    M-->>C: Report completion and object key
    C-->>UI: Mark model ready
```

If a callback goes missing, [Convex](convex/trellis.ts) checks the [worker's status endpoint](services/trellis/deploy.py) to recover the result. The trial dashboard shows credit usage and history.

### How shared models open

Visitors can explore a shared model without signing in. The [viewer page](app/share) and its asset routes each [validate the link](convex/modelShares.ts), so revoking it also blocks new requests for the model file.

```mermaid
flowchart TD
    A[Visitor opens a share link] --> B{Is the link active?}
    B -->|No| C[Show unavailable page]
    B -->|Yes| D[Load shared viewer]
    D --> E{Still active when the GLB is requested?}
    E -->|No| F[Return 404]
    E -->|Yes| G[Next.js streams the GLB from R2]
    G --> H[Three.js displays the model]
```

## Run locally

You need Node.js 22 or newer, npm, a Clerk application, and a Convex development deployment. These steps start the authenticated app. Uploads and 3D generation also require the services below.

```bash
git clone https://github.com/sashantnipate/Rhapsody.git
cd Rhapsody
npm ci
```

Create `.env.local` in the project root with your Clerk development keys.

```dotenv
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_replace_me
CLERK_SECRET_KEY=sk_test_replace_me
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
```

In Clerk, enable the Convex integration or create a JWT template named `convex` using the Convex preset. Keep the audience set to `convex` and include the `name` and `email` claims for profiles.

Run `npx convex dev --once` to link a development deployment. The CLI writes `CONVEX_DEPLOYMENT` and `NEXT_PUBLIC_CONVEX_URL` to `.env.local`. If the first sync stops at a missing issuer, set it using the Frontend API URL from the same Clerk instance, then start Convex.

```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://your-instance.clerk.accounts.dev
npx convex dev
```

Before starting Next.js, check that `.env.local` contains both URLs for the same Convex development deployment. Add `NEXT_PUBLIC_CONVEX_SITE_URL` if it is missing. You can find both values in your [Convex deployment settings](https://docs.convex.dev/dashboard/deployments/deployment-settings).

```dotenv
NEXT_PUBLIC_CONVEX_URL=https://your-deployment.convex.cloud
NEXT_PUBLIC_CONVEX_SITE_URL=https://your-deployment.convex.site
```

`NEXT_PUBLIC_CONVEX_URL` connects the app's Convex client. `NEXT_PUBLIC_CONVEX_SITE_URL` is the base URL the browser uses for image uploads to the `/workspaces` HTTP action.

Keep Convex running. In a second terminal, run `npm run dev` and open [localhost:3000](http://localhost:3000).

## Set up generation

The Python workers run on Modal. You need a private Cloudflare R2 bucket, a Modal account, and a Hugging Face token with access to the required model weights. GPU runs and storage can incur charges.

<details>
<summary><strong>Configure storage, deploy the workers, and connect Convex</strong></summary>

### 1. Configure R2

Set these values in `.env.local`, in the Convex development deployment, and in a Modal secret named `rhapsody-r2-config`. Use credentials scoped to the bucket with object read and write access.

```dotenv
R2_ACCOUNT_ID=
R2_BUCKET_NAME=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
```

Keep credentials out of Git and client-side environment variables.

### 2. Create the remaining Modal secrets

| Modal secret | Contents |
| --- | --- |
| `rhapsody-trellis-hf` | `HF_TOKEN` for downloading model weights |
| `rhapsody-trellis-callback` | `CONVEX_SITE_URL` uses the same `.convex.site` base URL as `NEXT_PUBLIC_CONVEX_SITE_URL`. The worker reads it from this Modal secret to send callbacks to `/trellis/events`. Include a randomly generated `TRELLIS_CALLBACK_SECRET` in the same secret. |

### 3. Prepare weights and deploy

From the repository root, use an activated Python virtual environment and the same Modal environment for the secrets, volumes, and deployments.

```bash
python -m pip install -r services/requirements.txt fastapi
python -m modal setup
modal run services/background_removal/download_weights.py
modal run -m services.trellis.download_weights
modal deploy services/background_removal/deploy.py
modal deploy -m services.trellis.deploy
```

### 4. Connect Convex to Modal

Set these variables on the same Convex deployment as the Clerk issuer. Convex reads them from its [environment configuration](convex/convex.config.ts).

| Variable | Value |
| --- | --- |
| `BACKGROUND_URL` | Background removal endpoint from Modal |
| `TRELLIS_URL` | TRELLIS.2 API base URL, without `/submit` or `/status` |
| `MODAL_KEY`, `MODAL_SECRET` | Modal proxy authentication token pair for the protected endpoints |
| `TRELLIS_CALLBACK_SECRET` | Same secret used in `rhapsody-trellis-callback` |

</details>

## References and acknowledgments

Built by [Sashant Nipate](https://github.com/sashantnipate). Thank you to the researchers who released the models and weights, and to the maintainers whose tools make it possible to take a single image all the way to an interactive 3D viewer.

### Research behind Rhapsody

| Project | Contribution | References |
| --- | --- | --- |
| **BiRefNet** · Peng Zheng and coauthors | Separates the subject from its background before 3D generation. | [Paper](https://arxiv.org/abs/2401.03407) · [Code](https://github.com/ZhengPeng7/BiRefNet) · [Weights](https://huggingface.co/ZhengPeng7/BiRefNet) |
| **TRELLIS.2 and O-Voxel** · Jianfeng Xiang and coauthors at Microsoft and partner institutions | Generate geometry and surface appearance from the processed image. Rhapsody uses O-Voxel's export tools to produce the GLB. | [Paper](https://arxiv.org/abs/2512.14692) · [Code](https://github.com/microsoft/TRELLIS.2) · [Weights](https://huggingface.co/microsoft/TRELLIS.2-4B) |

### Tools and communities

- **GPU processing and mesh export** — Thanks to the contributors behind [PyTorch](https://pytorch.org/), [CuMesh](https://github.com/JeffreyXiang/CuMesh), [FlexGEMM](https://github.com/JeffreyXiang/FlexGEMM), [nvdiffrast](https://github.com/NVlabs/nvdiffrast), [nvdiffrec](https://github.com/NVlabs/nvdiffrec), and [utils3d](https://github.com/EasternJournalist/utils3d).
- **Interactive viewer and workspace** — Thanks to the [Three.js](https://threejs.org/), [React](https://react.dev/), [Next.js](https://nextjs.org/), [Tailwind CSS](https://tailwindcss.com/), [shadcn/ui](https://ui.shadcn.com/), and [Lucide](https://lucide.dev/) communities.
- **Services** — [Clerk](https://clerk.com/) handles sign-in, [Convex](https://www.convex.dev/) coordinates jobs, [Modal](https://modal.com/) runs the workers, [Hugging Face](https://huggingface.co/) hosts the weights, and [Cloudflare R2](https://developers.cloudflare.com/r2/) stores the images and models.
