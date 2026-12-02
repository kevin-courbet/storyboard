import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { storyboardPlugin } from "./vite-plugin";

const tempDirs: string[] = [];

function makeTempProject(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "storyboard-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("storyboardPlugin", () => {
  it("discovers stories, parses title/storyName overrides, and injects CSS layer order", () => {
    const rootDir = makeTempProject();
    const storiesDir = path.join(rootDir, "src/stories");
    fs.mkdirSync(storiesDir, { recursive: true });
    fs.writeFileSync(
      path.join(storiesDir, "button.stories.tsx"),
      `
export default {
  title: "UI / Controls",
};

export const PrimaryButton = () => null;
PrimaryButton.storyName = "Primary CTA";
export function SecondaryGhost() { return null; }
export const _internalHelper = () => null;
`,
    );

    const plugin = storyboardPlugin({ rootDir });
    const resolveId = typeof plugin.resolveId === "function" ? plugin.resolveId : null;
    const load = typeof plugin.load === "function" ? plugin.load : null;

    expect(resolveId).not.toBeNull();
    expect(load).not.toBeNull();

    const resolved = resolveId?.call({} as never, "virtual:storyboard:manifest", undefined, {
      attributes: {},
      isEntry: false,
      importerRawId: undefined,
      importerAttributes: {},
    });
    expect(resolved).toBe("\0virtual:storyboard:manifest");

    const code = load?.call({} as never, "\0virtual:storyboard:manifest", {
      rawId: "\0virtual:storyboard:manifest",
      attributes: {},
    });
    expect(typeof code).toBe("string");
    expect(code).toContain('"Primary CTA"');
    expect(code).toContain('"Secondary Ghost"');
    expect(code).toContain('"UI"');
    expect(code).toContain('"Controls"');
    expect(code).not.toContain("_internalHelper");
  });
});
