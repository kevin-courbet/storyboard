import stylex from "@stylexjs/unplugin";
import viteReact from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { UserConfig } from "vite";
import { storyboardPlugin } from "./vite-plugin";

const packageRootDir = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

export interface CreateStoryboardConfigOptions {
  /** Root directory of the host project containing stories (typically `process.cwd()`). */
  readonly rootDir: string;
  /** Dev server port (defaults to 4325). */
  readonly port?: number;
  /** Dev server host (defaults to "127.0.0.1"). */
  readonly host?: string;
  /** Optional relative path from rootDir to a StoryboardSetupModule file. */
  readonly setupFile?: string;
  /** Story discovery glob relative to rootDir (defaults to "src/**\/*.stories.{ts,tsx}"). */
  readonly storiesGlob?: string;
  /** Static build output directory relative to rootDir (defaults to ".storyboard-dist"). */
  readonly outDir?: string;
  /** Optional additional path aliases forwarded to Vite and StyleX. */
  readonly aliases?: Record<string, string>;
}

export function createStoryboardConfig(options: CreateStoryboardConfigOptions): UserConfig {
  const normalizedRootDir = path.resolve(options.rootDir);
  const isDev = process.env.NODE_ENV !== "production";

  const viteAliases: Record<string, string> = {
    "@": path.resolve(normalizedRootDir, "src"),
    "@kevin-courbet/storyboard/types": path.resolve(packageRootDir, "src/types.ts"),
    "@kevin-courbet/storyboard/a11y": path.resolve(packageRootDir, "src/a11y-audit.ts"),
    "@kevin-courbet/storyboard": path.resolve(packageRootDir, "src/index.ts"),
    ...options.aliases,
  };

  const stylexAliases: Record<string, string[]> = {
    "@/*": [`${normalizedRootDir}/src/*`],
  };
  for (const [key, target] of Object.entries(options.aliases ?? {})) {
    const globKey = key.endsWith("/*") ? key : `${key.replace(/\/+$/, "")}/*`;
    const globTarget = target.endsWith("/*") ? target : `${target.replace(/\/+$/, "")}/*`;
    stylexAliases[globKey] = [globTarget];
  }

  return {
    root: packageRootDir,
    plugins: [
      stylex.vite({
        useCSSLayers: true,
        dev: isDev,
        devPersistToDisk: false,
        unstable_moduleResolution: { type: "commonJS", rootDir: normalizedRootDir },
        aliases: stylexAliases,
      }),
      storyboardPlugin({
        rootDir: normalizedRootDir,
        setupFile: options.setupFile,
        storiesGlob: options.storiesGlob,
      }),
      viteReact(),
    ],
    resolve: {
      alias: viteAliases,
      dedupe: ["react", "react-dom", "@stylexjs/stylex", "react-aria-components", "lucide-react"],
    },
    optimizeDeps: {
      exclude: ["@kevin-courbet/storyboard", "@stylexjs/stylex"],
    },
    build: {
      outDir: path.resolve(normalizedRootDir, options.outDir ?? ".storyboard-dist"),
      emptyOutDir: true,
    },
    server: {
      host: options.host ?? "127.0.0.1",
      port: options.port ?? 4325,
      strictPort: true,
      fs: {
        allow: [normalizedRootDir, packageRootDir],
      },
    },
  };
}
