# @kevin-courbet/storyboard

A fast, stack-native Ladle-style component workbench and UX storyboarding tool built for **Vite 8, React 19, StyleX (`@stylexjs/unplugin` with `useCSSLayers: true`), React Aria, and Bun**.

## Features

- **Instant cold start (~170ms)** with lazy `*.stories.tsx` discovery and live HMR via `virtual:storyboard:manifest`.
- **StyleX cascade-layer protection**: injects `@layer reset, priority1, priority2, priority3, priority4;` before `/virtual:stylex.css` so resets never clobber StyleX utilities.
- **Interactive Workbench**: searchable nested story tree (`/` or `⌘K`), collapsible sidebar (`[`), viewport presets (`Responsive`, `Desktop 1280px`, `Tablet 820px`, `Mobile 390px`), draggable right-edge resize handle with live pixel readout, Light/Dark theme sync (including portaled React Aria overlays), Copy Link, `?` keyboard shortcuts, and chromeless preview mode (`F`).
- **Built-in Addons (`C`)**:
  - **Controls**: interactive `boolean`, `radio` chips, `select`, `text`, and spinner-free `number` controls generated from `argTypes`.
  - **Actions**: timestamped callback log via `context.logAction(...)`.
  - **A11y**: live WCAG 2.2 DOM audit covering accessible names, form labels, heading order, overlay overflow, 24x24px target size, and real WCAG 2.2 AA contrast ratios (supporting `oklch` and `lab`).
- **Static Builds**: `storyboard build` outputs a standalone code-split bundle to `.storyboard-dist/`.

## Usage

### 1. Create `vite.storyboard.config.ts`

```ts
import { createStoryboardConfig } from "@kevin-courbet/storyboard/vite";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const rootDir = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig(
  createStoryboardConfig({
    rootDir,
    port: Number(process.env.STORYBOARD_PORT ?? "4325"),
    setupFile: "src/stories/storyboard.setup.tsx",
  }),
);
```

Or run the bundled CLI directly without a config file:

```bash
bunx storyboard dev --port 4325
bunx storyboard build
```

### 2. Optional host theme setup (`src/stories/storyboard.setup.tsx`)

```tsx
import "@/styles/app.css";
import type { StoryboardSetupModule } from "@kevin-courbet/storyboard/types";

const setup: StoryboardSetupModule = {
  brandTitle: "My App Storyboard",
  defaultTheme: "dark",
  applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  },
};

export default setup;
```

### 3. Write stories (`src/stories/*.stories.tsx`)

```tsx
import type { StoryFn, StoryMeta } from "@kevin-courbet/storyboard/types";

const meta: StoryMeta<{ label: string }> = {
  title: "UI / Button",
  args: { label: "Save changes" },
  argTypes: {
    label: { control: "text", label: "Label" },
  },
};

export default meta;

export const Primary: StoryFn<{ label: string }> = (args, ctx) => (
  <button type="button" onClick={() => ctx.logAction("click", args.label)}>
    {args.label}
  </button>
);
```
