#!/usr/bin/env bun
import fs from "node:fs";
import path from "node:path";
import { build, createServer } from "vite";
import { createStoryboardConfig } from "../src/create-config";

function parseArgs(argv: readonly string[]) {
  let command: "dev" | "build" = "dev";
  let port = Number(process.env.STORYBOARD_PORT ?? "4325");
  let host = process.env.STORYBOARD_HOST ?? "127.0.0.1";
  let setupFile: string | undefined;
  let storiesGlob: string | undefined;
  let outDir: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "dev" || arg === "build") {
      command = arg;
    } else if (arg === "--port" && argv[i + 1]) {
      port = Number(argv[i + 1]);
      i += 1;
    } else if (arg === "--host" && argv[i + 1]) {
      host = argv[i + 1] ?? host;
      i += 1;
    } else if (arg === "--setup" && argv[i + 1]) {
      setupFile = argv[i + 1];
      i += 1;
    } else if (arg === "--stories" && argv[i + 1]) {
      storiesGlob = argv[i + 1];
      i += 1;
    } else if (arg === "--out" && argv[i + 1]) {
      outDir = argv[i + 1];
      i += 1;
    } else if (arg === "--help" || arg === "-h") {
      process.stdout.write(
        "Usage: storyboard [dev|build] [--port 4325] [--host 127.0.0.1] [--setup path] [--stories glob] [--out dir]\n",
      );
      process.exit(0);
    }
  }

  return { command, port, host, setupFile, storiesGlob, outDir };
}

function detectSetupFile(rootDir: string): string | undefined {
  const candidates = [
    "src/stories/storyboard.setup.tsx",
    "src/stories/storyboard.setup.ts",
    "storyboard.setup.tsx",
    "storyboard.setup.ts",
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(path.resolve(rootDir, candidate))) {
      return candidate;
    }
  }
  return undefined;
}

async function main() {
  const rootDir = process.cwd();
  const parsed = parseArgs(process.argv.slice(2));
  const setupFile = parsed.setupFile ?? detectSetupFile(rootDir);

  if (parsed.command === "build") {
    process.env.NODE_ENV = "production";
    const config = createStoryboardConfig({
      rootDir,
      setupFile,
      storiesGlob: parsed.storiesGlob,
      outDir: parsed.outDir,
    });
    await build({ ...config, configFile: false });
    return;
  }

  const config = createStoryboardConfig({
    rootDir,
    port: parsed.port,
    host: parsed.host,
    setupFile,
    storiesGlob: parsed.storiesGlob,
  });
  const server = await createServer({ ...config, configFile: false });
  await server.listen();
  server.printUrls();
}

await main();
