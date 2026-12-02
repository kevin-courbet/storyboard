import fs from "node:fs";
import path from "node:path";
import type { Plugin, ViteDevServer } from "vite";

export interface StoryboardPluginOptions {
  readonly storiesGlob?: string;
  readonly setupFile?: string;
  readonly rootDir: string;
}

interface ParsedStoryExport {
  readonly exportName: string;
  readonly name: string;
}

interface ParsedStoryFile {
  readonly absPath: string;
  readonly relPath: string;
  readonly title: string;
  readonly groupPath: readonly string[];
  readonly exports: readonly ParsedStoryExport[];
}

const VIRTUAL_MANIFEST_ID = "virtual:storyboard:manifest";
const RESOLVED_VIRTUAL_MANIFEST_ID = `\0${VIRTUAL_MANIFEST_ID}`;
const DEFAULT_STORIES_GLOB = "src/**/*.stories.{ts,tsx}";
const STYLEX_LAYER_DECLARATION = "@layer reset, priority1, priority2, priority3, priority4;";
const IGNORED_DIRS = new Set(["node_modules", ".git", ".output", ".tanstack", "dist", "build"]);

function toPosixPath(filePath: string): string {
  return filePath.split(path.sep).join("/");
}

function globToRegExp(glob: string): RegExp {
  const normalized = toPosixPath(glob).replace(/^\.\//, "");
  let pattern = "^";
  let index = 0;

  while (index < normalized.length) {
    const ch = normalized[index];
    if (ch === "*") {
      if (normalized[index + 1] === "*") {
        if (normalized[index + 2] === "/") {
          pattern += "(?:.*/)?";
          index += 3;
        } else {
          pattern += ".*";
          index += 2;
        }
      } else {
        pattern += "[^/]*";
        index += 1;
      }
      continue;
    }

    if (ch === "?") {
      pattern += "[^/]";
      index += 1;
      continue;
    }

    if (ch === "{") {
      const closeIndex = normalized.indexOf("}", index + 1);
      if (closeIndex !== -1) {
        const inner = normalized.slice(index + 1, closeIndex);
        const parts = inner.split(",").map((part) => part.replace(/[.+^$()|[\]\\]/g, "\\$&"));
        pattern += `(?:${parts.join("|")})`;
        index = closeIndex + 1;
        continue;
      }
    }

    if (ch !== undefined) {
      pattern += ch.replace(/[.+^$()|[\]\\]/g, "\\$&");
    }
    index += 1;
  }

  pattern += "$";
  return new RegExp(pattern);
}

function getSearchRoot(normalizedRootDir: string, glob: string): string {
  const normalizedGlob = toPosixPath(glob).replace(/^\.\//, "");
  const segments = normalizedGlob.split("/");
  const staticSegments: string[] = [];

  for (const segment of segments) {
    if (segment.includes("*") || segment.includes("?") || segment.includes("{")) {
      break;
    }
    staticSegments.push(segment);
  }

  if (staticSegments.length === 0) {
    return normalizedRootDir;
  }

  return path.join(normalizedRootDir, ...staticSegments);
}

function walkFiles(dir: string, results: string[]): void {
  if (!fs.existsSync(dir)) {
    return;
  }

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) {
        continue;
      }
      walkFiles(path.join(dir, entry.name), results);
    } else if (entry.isFile()) {
      results.push(path.join(dir, entry.name));
    }
  }
}

function stripCommentsPreservingStrings(source: string): string {
  let out = "";
  let index = 0;
  const len = source.length;

  while (index < len) {
    const ch = source[index];
    const next = source[index + 1];

    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      out += ch;
      index += 1;
      while (index < len) {
        const curr = source[index];
        out += curr;
        if (curr === "\\") {
          const escaped = source[index + 1];
          if (escaped !== undefined) {
            out += escaped;
            index += 2;
            continue;
          }
        }
        index += 1;
        if (curr === quote) {
          break;
        }
      }
      continue;
    }

    if (ch === "/" && next === "/") {
      index += 2;
      while (index < len && source[index] !== "\n") {
        index += 1;
      }
      continue;
    }

    if (ch === "/" && next === "*") {
      index += 2;
      while (index < len && !(source[index] === "*" && source[index + 1] === "/")) {
        if (source[index] === "\n") {
          out += "\n";
        }
        index += 1;
      }
      index += 2;
      continue;
    }

    out += ch;
    index += 1;
  }

  return out;
}

function unescapeStringLiteral(raw: string): string {
  return raw
    .replace(/\\n/g, "\n")
    .replace(/\\t/g, "\t")
    .replace(/\\r/g, "\r")
    .replace(/\\(["'`\\])/g, "$1");
}

function formatIdentifierToLabel(name: string): string {
  const spaced = name
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (spaced.length === 0) {
    return name;
  }

  return `${spaced.charAt(0).toUpperCase()}${spaced.slice(1)}`;
}

function formatFallbackTitle(relPath: string): string {
  const stripped = relPath
    .replace(/^src\//, "")
    .replace(/^stories\//, "")
    .replace(/\.stories\.(?:tsx|ts|jsx|js)$/, "");

  const segments = stripped
    .split("/")
    .filter((segment) => segment.length > 0)
    .map((segment) => formatIdentifierToLabel(segment));

  return segments.length > 0 ? segments.join(" / ") : "Stories";
}

function slugifySegment(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function extractBalancedObjectBody(source: string, openBraceIndex: number): string | null {
  let depth = 0;
  let index = openBraceIndex;
  const len = source.length;

  while (index < len) {
    const ch = source[index];
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      index += 1;
      while (index < len) {
        if (source[index] === "\\") {
          index += 2;
          continue;
        }
        if (source[index] === quote) {
          index += 1;
          break;
        }
        index += 1;
      }
      continue;
    }

    if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return source.slice(openBraceIndex + 1, index);
      }
    }
    index += 1;
  }

  return null;
}

function extractTitleFromObjectBody(body: string): string | null {
  const match = /\btitle\s*:\s*(["'`])((?:\\.|(?!\1)[^\\\r\n])*)\1/.exec(body);
  const rawValue = match?.[2];
  if (rawValue === undefined) {
    return null;
  }
  const trimmed = unescapeStringLiteral(rawValue).trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseDefaultMeta(code: string): {
  title: string | null;
  defaultExportIdent: string | null;
} {
  const inlineDefaultMatch = /\bexport\s+default\s*\{/.exec(code);
  if (inlineDefaultMatch) {
    const braceIndex = inlineDefaultMatch.index + inlineDefaultMatch[0].length - 1;
    const body = extractBalancedObjectBody(code, braceIndex);
    if (body !== null) {
      return {
        title: extractTitleFromObjectBody(body),
        defaultExportIdent: null,
      };
    }
  }

  const identDefaultMatch = /\bexport\s+default\s+([A-Za-z_$][A-Za-z0-9_$]*)\b/.exec(code);
  const defaultIdent = identDefaultMatch?.[1] ?? null;
  if (defaultIdent !== null) {
    const declPattern = new RegExp(`\\b(?:const|let|var)\\s+${defaultIdent}\\b[^=]*=\\s*\\{`);
    const declMatch = declPattern.exec(code);
    if (declMatch) {
      const braceIndex = declMatch.index + declMatch[0].length - 1;
      const body = extractBalancedObjectBody(code, braceIndex);
      if (body !== null) {
        return {
          title: extractTitleFromObjectBody(body),
          defaultExportIdent: defaultIdent,
        };
      }
    }
  }

  return { title: null, defaultExportIdent: defaultIdent };
}

function parseStoryFile(absPath: string, relPath: string): ParsedStoryFile {
  const rawSource = fs.readFileSync(absPath, "utf8");
  const code = stripCommentsPreservingStrings(rawSource);
  const { title: extractedTitle, defaultExportIdent } = parseDefaultMeta(code);

  const title = extractedTitle ?? formatFallbackTitle(relPath);
  const groupPath = title
    .split("/")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0);

  const storyNameOverrides = new Map<string, string>();
  const storyNameRegex =
    /\b([A-Za-z_$][A-Za-z0-9_$]*)\.storyName\s*=\s*(["'`])((?:\\.|(?!\2)[^\\\r\n])*)\2/g;
  for (const match of code.matchAll(storyNameRegex)) {
    const exportName = match[1];
    const overrideRaw = match[3];
    if (exportName !== undefined && overrideRaw !== undefined) {
      const trimmed = unescapeStringLiteral(overrideRaw).trim();
      if (trimmed.length > 0) {
        storyNameOverrides.set(exportName, trimmed);
      }
    }
  }

  const exportNames: string[] = [];
  const seen = new Set<string>();
  const skipNames = new Set<string>(["default", "__namedExportsOrder"]);
  if (defaultExportIdent !== null) {
    skipNames.add(defaultExportIdent);
  }

  const namedDeclRegex =
    /\bexport\s+(?:const|let|var|(?:async\s+)?function)\s+([A-Za-z_$][A-Za-z0-9_$]*)\b/g;
  for (const match of code.matchAll(namedDeclRegex)) {
    const exportName = match[1];
    if (
      exportName === undefined ||
      exportName.startsWith("_") ||
      skipNames.has(exportName) ||
      seen.has(exportName)
    ) {
      continue;
    }
    seen.add(exportName);
    exportNames.push(exportName);
  }

  const exports: ParsedStoryExport[] = exportNames.map((exportName) => ({
    exportName,
    name: storyNameOverrides.get(exportName) ?? formatIdentifierToLabel(exportName),
  }));

  return {
    absPath,
    relPath,
    title,
    groupPath: groupPath.length > 0 ? groupPath : [title],
    exports,
  };
}

function toImportSpecifier(absPath: string, _normalizedRootDir: string): string {
  return toPosixPath(absPath);
}

function generateManifestModule(
  normalizedRootDir: string,
  storiesGlob: string,
  setupFile: string | undefined,
): string {
  const matcher = globToRegExp(storiesGlob);
  const searchRoot = getSearchRoot(normalizedRootDir, storiesGlob);
  const candidateFiles: string[] = [];
  walkFiles(searchRoot, candidateFiles);

  const matchedFiles = candidateFiles
    .map((absPath) => ({
      absPath,
      relPath: toPosixPath(path.relative(normalizedRootDir, absPath)),
    }))
    .filter((file) => matcher.test(file.relPath))
    .sort((a, b) => a.relPath.localeCompare(b.relPath));

  const usedIds = new Set<string>();
  const entryBlocks: string[] = [];

  for (const file of matchedFiles) {
    const parsed = parseStoryFile(file.absPath, file.relPath);
    const importSpecifier = toImportSpecifier(parsed.absPath, normalizedRootDir);
    const groupSlug = parsed.groupPath.map(slugifySegment).filter(Boolean).join("-");

    for (const storyExport of parsed.exports) {
      const exportSlug = slugifySegment(formatIdentifierToLabel(storyExport.exportName));
      const baseId = groupSlug.length > 0 ? `${groupSlug}--${exportSlug}` : exportSlug;
      let storyId = baseId.length > 0 ? baseId : "story";
      let suffix = 2;
      while (usedIds.has(storyId)) {
        storyId = `${baseId}-${suffix}`;
        suffix += 1;
      }
      usedIds.add(storyId);

      entryBlocks.push(
        `  {\n` +
          `    id: ${JSON.stringify(storyId)},\n` +
          `    exportName: ${JSON.stringify(storyExport.exportName)},\n` +
          `    filePath: ${JSON.stringify(parsed.relPath)},\n` +
          `    title: ${JSON.stringify(parsed.title)},\n` +
          `    groupPath: ${JSON.stringify(parsed.groupPath)},\n` +
          `    name: ${JSON.stringify(storyExport.name)},\n` +
          `    loader: () => import(${JSON.stringify(importSpecifier)}),\n` +
          `  }`,
      );
    }
  }

  let setupLoaderCode = "export const setupLoader = async () => ({});";
  if (setupFile !== undefined && setupFile.length > 0) {
    const setupAbsPath = path.resolve(normalizedRootDir, setupFile);
    if (fs.existsSync(setupAbsPath)) {
      const setupSpecifier = toImportSpecifier(setupAbsPath, normalizedRootDir);
      setupLoaderCode =
        `export const setupLoader = async () => {\n` +
        `  const mod = await import(${JSON.stringify(setupSpecifier)});\n` +
        `  return mod.default ?? {};\n` +
        `};`;
    }
  }

  return (
    `export const stories = [\n` +
    `${entryBlocks.join(",\n")}\n` +
    `];\n\n` +
    `${setupLoaderCode}\n`
  );
}

export function storyboardPlugin(options: StoryboardPluginOptions): Plugin {
  const normalizedRootDir = path.resolve(options.rootDir);
  const storiesGlob = options.storiesGlob ?? DEFAULT_STORIES_GLOB;
  const matcher = globToRegExp(storiesGlob);
  const setupAbsPath =
    options.setupFile !== undefined && options.setupFile.length > 0
      ? path.resolve(normalizedRootDir, options.setupFile)
      : null;

  let lastManifestCode = "";
  let isBuild = false;

  const matchesStoryPath = (filePath: string): boolean => {
    const relPath = toPosixPath(path.relative(normalizedRootDir, path.resolve(filePath)));
    return matcher.test(relPath);
  };

  const matchesSetupPath = (filePath: string): boolean => {
    if (setupAbsPath === null) {
      return false;
    }
    return path.resolve(filePath) === setupAbsPath;
  };

  const invalidateManifest = (server: ViteDevServer): void => {
    const mod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_MANIFEST_ID);
    if (mod) {
      server.moduleGraph.invalidateModule(mod);
    }
    server.ws.send({ type: "full-reload", path: "*" });
  };

  return {
    name: "storyboard-plugin",

    configResolved(config) {
      isBuild = config.command === "build";
    },

    resolveId(id) {
      if (id === VIRTUAL_MANIFEST_ID) {
        return RESOLVED_VIRTUAL_MANIFEST_ID;
      }
      return null;
    },

    load(id) {
      if (id === RESOLVED_VIRTUAL_MANIFEST_ID) {
        lastManifestCode = generateManifestModule(
          normalizedRootDir,
          storiesGlob,
          options.setupFile,
        );
        return lastManifestCode;
      }
      return null;
    },

    configureServer(server) {
      const watchRoot = getSearchRoot(normalizedRootDir, storiesGlob);
      if (fs.existsSync(watchRoot)) {
        server.watcher.add(watchRoot);
      }
      if (setupAbsPath !== null) {
        server.watcher.add(path.dirname(setupAbsPath));
      }

      const handleAddOrUnlink = (filePath: string): void => {
        if (matchesStoryPath(filePath) || matchesSetupPath(filePath)) {
          invalidateManifest(server);
        }
      };

      const handleChange = (filePath: string): void => {
        if (matchesSetupPath(filePath)) {
          invalidateManifest(server);
          return;
        }
        if (matchesStoryPath(filePath)) {
          const nextCode = generateManifestModule(
            normalizedRootDir,
            storiesGlob,
            options.setupFile,
          );
          if (nextCode !== lastManifestCode) {
            lastManifestCode = nextCode;
            invalidateManifest(server);
          }
        }
      };

      server.watcher.on("add", handleAddOrUnlink);
      server.watcher.on("unlink", handleAddOrUnlink);
      server.watcher.on("change", handleChange);
    },

    transformIndexHtml(html) {
      const processedHtml = isBuild
        ? html.replace(/<link\s+rel="stylesheet"\s+href="\/virtual:stylex\.css"\s*\/?>\s*/g, "")
        : html;

      if (processedHtml.includes(STYLEX_LAYER_DECLARATION)) {
        return processedHtml;
      }
      return {
        html: processedHtml,
        tags: [
          {
            tag: "style",
            children: STYLEX_LAYER_DECLARATION,
            injectTo: "head-prepend",
          },
        ],
      };
    },
  };
}
