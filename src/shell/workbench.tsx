import * as stylex from "@stylexjs/stylex";
import { AlertTriangle } from "lucide-react";
import {
  type ComponentType,
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { darkShadows, darkTheme, lightShadows, lightTheme } from "./themes";
import { runA11yAudit } from "../a11y-audit";
import type {
  A11yAuditResult,
  ActionLogEntry,
  ArgControl,
  StoryboardSetupModule,
  StoryContext,
  StoryDecorator,
  StoryEntry,
  StoryFn,
  StoryLayoutMode,
  StoryMeta,
  StoryThemeMode,
  StoryViewportId,
} from "../types";
import { AddonsPanel, type AddonTabId } from "./addons-panel";
import { CanvasFrame } from "./canvas-frame";
import { StoryboardSidebar } from "./sidebar";
import { shellStyles } from "./styles";
import { StoryboardToolbar } from "./toolbar";

type WorkbenchMode = "full" | "preview";

interface ParsedUrlState {
  readonly storyId: string | null;
  readonly theme: StoryThemeMode | null;
  readonly viewport: StoryViewportId | null;
  readonly mode: WorkbenchMode;
}

interface LoadedStoryState {
  readonly storyId: string;
  readonly meta: StoryMeta | null;
  readonly fn: StoryFn;
  readonly defaultArgs: Record<string, unknown>;
  readonly argTypes: Record<string, ArgControl>;
  readonly layout: StoryLayoutMode;
  readonly description?: string;
  readonly preferredViewport?: StoryViewportId;
}

interface LoadErrorState {
  readonly storyId: string;
  readonly message: string;
}

interface ActionBucket {
  readonly storyId: string | null;
  readonly items: readonly ActionLogEntry[];
}

interface DecoratorRuntimeValue {
  readonly decorators: readonly StoryDecorator[];
  readonly fn: StoryFn;
  readonly args: Record<string, unknown>;
  readonly context: StoryContext;
}

const DecoratorRuntimeContext = createContext<DecoratorRuntimeValue | null>(null);

function StoryLeaf() {
  const runtime = useContext(DecoratorRuntimeContext);
  if (!runtime) return null;
  return runtime.fn(runtime.args, runtime.context);
}

function makeDepthComponent(depth: number): ComponentType {
  return function DecoratorDepth() {
    const runtime = useContext(DecoratorRuntimeContext);
    if (!runtime) return null;
    const decorator = runtime.decorators[depth];
    if (!decorator) {
      return runtime.fn(runtime.args, runtime.context);
    }
    const NextLayer = DECORATOR_DEPTH_COMPONENTS[depth + 1] ?? StoryLeaf;
    return decorator(NextLayer, runtime.context);
  };
}

const DECORATOR_DEPTH_COMPONENTS: readonly ComponentType[] = Array.from({ length: 16 }, (_, idx) =>
  makeDepthComponent(idx),
);

const DecoratedStoryRoot: ComponentType = DECORATOR_DEPTH_COMPONENTS[0] ?? StoryLeaf;

let nextActionCounter = 0;

function isStoryFn(candidate: unknown): candidate is StoryFn {
  return typeof candidate === "function";
}

function parseTheme(raw: string | null): StoryThemeMode | null {
  if (raw === "light" || raw === "dark") return raw;
  return null;
}

function parseViewport(raw: string | null): StoryViewportId | null {
  if (raw === "responsive" || raw === "desktop" || raw === "tablet" || raw === "mobile") {
    return raw;
  }
  return null;
}

function parseMode(raw: string | null): WorkbenchMode {
  return raw === "preview" ? "preview" : "full";
}

function parseUrlState(search: string, stories: readonly StoryEntry[]): ParsedUrlState {
  const params = new URLSearchParams(search);
  const rawStory = params.get("story");
  const matchedStory = rawStory ? stories.find((entry) => entry.id === rawStory) : undefined;
  const fallbackStoryId = stories[0]?.id ?? null;

  return {
    storyId: matchedStory?.id ?? fallbackStoryId,
    theme: parseTheme(params.get("theme")),
    viewport: parseViewport(params.get("viewport")),
    mode: parseMode(params.get("mode")),
  };
}

function formatPayload(payload: unknown): string {
  if (payload === undefined) return "undefined";
  if (typeof payload === "string") return payload;
  try {
    return JSON.stringify(payload, null, 2) ?? String(payload);
  } catch {
    return String(payload);
  }
}

function formatTimeStamp(date: Date): string {
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tagName = target.tagName.toUpperCase();
  if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") {
    return true;
  }
  return target.closest('[contenteditable="true"]') !== null;
}

function applyFallbackTheme(theme: StoryThemeMode): () => void {
  const darkClasses = (stylex.props(darkTheme, darkShadows).className ?? "")
    .split(/\s+/)
    .filter((token) => token.length > 0);
  const lightClasses = (stylex.props(lightTheme, lightShadows).className ?? "")
    .split(/\s+/)
    .filter((token) => token.length > 0);

  const root = document.documentElement;
  const toAdd = theme === "dark" ? darkClasses : lightClasses;
  const toRemove = theme === "dark" ? lightClasses : darkClasses;

  for (const cls of toRemove) {
    root.classList.remove(cls);
  }
  for (const cls of toAdd) {
    root.classList.add(cls);
  }
  root.dataset.theme = theme;
  root.style.colorScheme = theme;

  return () => {
    for (const cls of toAdd) {
      root.classList.remove(cls);
    }
  };
}

export interface StoryboardWorkbenchProps {
  readonly stories: readonly StoryEntry[];
  readonly setupLoader: () => Promise<StoryboardSetupModule>;
}

export function StoryboardWorkbench({ stories, setupLoader }: StoryboardWorkbenchProps) {
  const initialUrl = useMemo(() => {
    if (typeof window === "undefined") {
      return {
        storyId: stories[0]?.id ?? null,
        theme: null,
        viewport: null,
        mode: "full" as WorkbenchMode,
      };
    }
    return parseUrlState(window.location.search, stories);
  }, [stories]);

  const urlExplicitThemeRef = useRef<boolean>(initialUrl.theme !== null);
  const viewportSourceRef = useRef<"url" | "user" | "story" | "default">(
    initialUrl.viewport !== null ? "url" : "default",
  );

  const [setup, setSetup] = useState<StoryboardSetupModule>({});
  const [activeStoryId, setActiveStoryId] = useState<string | null>(initialUrl.storyId);
  const [theme, setTheme] = useState<StoryThemeMode>(initialUrl.theme ?? "light");
  const [viewport, setViewport] = useState<StoryViewportId>(initialUrl.viewport ?? "responsive");
  const [customWidth, setCustomWidth] = useState<number | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const [mode, setMode] = useState<WorkbenchMode>(initialUrl.mode);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [addonsOpen, setAddonsOpen] = useState(false);
  const [activeAddonTab, setActiveAddonTab] = useState<AddonTabId>("controls");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [loadedStory, setLoadedStory] = useState<LoadedStoryState | null>(null);
  const [loadError, setLoadError] = useState<LoadErrorState | null>(null);

  const [args, setArgs] = useState<Record<string, unknown>>({});
  const [actionBucket, setActionBucket] = useState<ActionBucket>({
    storyId: initialUrl.storyId,
    items: [],
  });
  const [a11yResult, setA11yResult] = useState<A11yAuditResult | null>(null);
  const [measuredWidth, setMeasuredWidth] = useState<number>(0);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const activeStory = useMemo(
    () => stories.find((entry) => entry.id === activeStoryId) ?? null,
    [stories, activeStoryId],
  );

  const activeLoadedStory =
    activeStory && loadedStory?.storyId === activeStory.id ? loadedStory : null;
  const activeLoadError =
    activeStory && loadError?.storyId === activeStory.id ? loadError.message : null;
  const isLoadingStory =
    activeStory !== null && activeLoadedStory === null && activeLoadError === null;

  const actions = actionBucket.storyId === activeStoryId ? actionBucket.items : [];
  const brandTitle = setup.brandTitle ?? "Storyboard";

  // Load setup module once.
  useEffect(() => {
    let cancelled = false;
    void setupLoader()
      .then((mod) => {
        if (cancelled) return;
        setSetup(mod);
        if (!urlExplicitThemeRef.current && mod.defaultTheme) {
          setTheme(mod.defaultTheme);
        }
      })
      .catch(() => {
        // Fallback to empty setup if setupLoader rejects.
      });
    return () => {
      cancelled = true;
    };
  }, [setupLoader]);

  // Apply both the Storyboard workbench theme and the host app setup theme to document.documentElement
  // so both shell chrome and portaled host overlays inherit the active theme.
  useEffect(() => {
    const cleanupWorkbench = applyFallbackTheme(theme);
    const cleanupHost = setup.applyTheme ? setup.applyTheme(theme) : undefined;
    document.documentElement.dataset.theme = theme;
    return () => {
      if (typeof cleanupHost === "function") cleanupHost();
      cleanupWorkbench();
    };
  }, [setup, theme]);

  // Keep browser tab title informative.
  useEffect(() => {
    if (activeStory) {
      document.title = `${activeStory.name} - ${brandTitle}`;
    } else {
      document.title = brandTitle;
    }
  }, [activeStory, brandTitle]);

  // Sync URL query params on navigation/state change.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (activeStoryId) {
      params.set("story", activeStoryId);
    } else {
      params.delete("story");
    }
    params.set("theme", theme);
    params.set("viewport", viewport);
    params.set("mode", mode);

    const nextSearch = `?${params.toString()}`;
    if (window.location.search !== nextSearch) {
      const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
      window.history.replaceState(null, "", nextUrl);
    }
  }, [activeStoryId, theme, viewport, mode]);

  // Sync on browser popstate.
  useEffect(() => {
    const handlePopState = () => {
      const parsed = parseUrlState(window.location.search, stories);
      setActiveStoryId(parsed.storyId);
      setCustomWidth(null);
      if (parsed.theme) setTheme(parsed.theme);
      if (parsed.viewport) {
        viewportSourceRef.current = "url";
        setViewport(parsed.viewport);
      }
      setMode(parsed.mode);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [stories]);

  // Lazily load active story module whenever activeStory changes.
  useEffect(() => {
    if (!activeStory) return;

    let cancelled = false;

    void activeStory
      .loader()
      .then((mod) => {
        if (cancelled) return;
        const candidate = mod[activeStory.exportName];
        if (!isStoryFn(candidate)) {
          setLoadedStory(null);
          setLoadError({
            storyId: activeStory.id,
            message: `Export "${activeStory.exportName}" in ${activeStory.filePath} is not a story function.`,
          });
          return;
        }

        const meta = mod.default ?? null;
        const defaultArgs: Record<string, unknown> = {
          ...meta?.args,
          ...candidate.args,
        };
        const argTypes: Record<string, ArgControl> = {
          ...meta?.argTypes,
          ...candidate.argTypes,
        };
        const layout: StoryLayoutMode =
          candidate.parameters?.layout ?? meta?.parameters?.layout ?? "padded";
        const description =
          candidate.parameters?.description ?? meta?.parameters?.description ?? meta?.description;
        const preferredViewport = candidate.parameters?.viewport ?? meta?.parameters?.viewport;

        setLoadError(null);
        setLoadedStory({
          storyId: activeStory.id,
          meta,
          fn: candidate,
          defaultArgs,
          argTypes,
          layout,
          description,
          preferredViewport,
        });
        setArgs(defaultArgs);

        if (preferredViewport && viewportSourceRef.current !== "url") {
          viewportSourceRef.current = "story";
          setViewport(preferredViewport);
        } else if (!preferredViewport && viewportSourceRef.current === "story") {
          viewportSourceRef.current = "default";
          setViewport("responsive");
        }
        if (viewportSourceRef.current === "url") {
          viewportSourceRef.current = "user";
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadedStory(null);
        setLoadError({
          storyId: activeStory.id,
          message: err instanceof Error ? err.message : String(err),
        });
      });

    return () => {
      cancelled = true;
    };
  }, [activeStory]);

  // Measure live canvas width with ResizeObserver.
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const updateWidth = () => {
      setMeasuredWidth(Math.round(el.getBoundingClientRect().width));
    };

    updateWidth();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const first = entries[0];
      if (!first) return;
      setMeasuredWidth(Math.round(first.contentRect.width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeStoryId, mode]);

  // Run accessibility audit (manual + debounced automatic on state changes).
  const runAuditNow = useCallback(() => {
    const el = canvasRef.current;
    if (!el) return;
    setA11yResult(runA11yAudit(el));
  }, []);

  useEffect(() => {
    if (!activeLoadedStory || isLoadingStory) return;
    const timer = window.setTimeout(() => {
      runAuditNow();
    }, 250);
    return () => window.clearTimeout(timer);
  }, [activeLoadedStory, isLoadingStory, args, theme, viewport, customWidth, mode, runAuditNow]);

  const handleSelectStory = useCallback((storyId: string) => {
    setActiveStoryId(storyId);
    setCustomWidth(null);
  }, []);

  const handleSelectViewport = useCallback((nextViewport: StoryViewportId) => {
    viewportSourceRef.current = "user";
    setViewport(nextViewport);
    setCustomWidth(null);
  }, []);

  const handleToggleTheme = useCallback(() => {
    urlExplicitThemeRef.current = true;
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const handleArgChange = useCallback((key: string, value: unknown) => {
    setArgs((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleResetArgs = useCallback(() => {
    if (!activeLoadedStory) return;
    setArgs({ ...activeLoadedStory.defaultArgs });
  }, [activeLoadedStory]);

  const logAction = useCallback(
    (name: string, payload?: unknown) => {
      nextActionCounter += 1;
      const entry: ActionLogEntry = {
        id: `action-${String(nextActionCounter)}`,
        timestamp: formatTimeStamp(new Date()),
        name,
        payload: formatPayload(payload),
      };
      setActionBucket((prev) => {
        const base = prev.storyId === activeStoryId ? prev.items : [];
        return {
          storyId: activeStoryId,
          items: [entry, ...base].slice(0, 100),
        };
      });
    },
    [activeStoryId],
  );

  const handleClearActions = useCallback(() => {
    setActionBucket({ storyId: activeStoryId, items: [] });
  }, [activeStoryId]);

  const focusSidebarSearch = useCallback(() => {
    if (mode === "preview") {
      setMode("full");
    }
    setSidebarOpen(true);
    window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    });
  }, [mode]);

  // Global keyboard shortcuts.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        focusSidebarSearch();
        return;
      }

      if (isEditableEventTarget(event.target)) return;

      if (event.altKey && !event.metaKey && !event.ctrlKey) {
        if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          if (stories.length === 0) return;
          event.preventDefault();
          const currentIdx = stories.findIndex((entry) => entry.id === activeStoryId);
          const safeIdx = currentIdx >= 0 ? currentIdx : 0;
          const delta = event.key === "ArrowDown" ? 1 : -1;
          const nextIdx = (safeIdx + delta + stories.length) % stories.length;
          const targetStory = stories[nextIdx];
          if (targetStory) {
            setActiveStoryId(targetStory.id);
            setCustomWidth(null);
          }
        }
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === "/") {
        event.preventDefault();
        focusSidebarSearch();
      } else if (event.key === "[") {
        if (mode === "full") {
          event.preventDefault();
          setSidebarOpen((prev) => !prev);
        }
      } else if (event.key === "c" || event.key === "C") {
        if (mode === "full") {
          event.preventDefault();
          setAddonsOpen((prev) => !prev);
        }
      } else if (event.key === "f" || event.key === "F") {
        event.preventDefault();
        setMode((prev) => (prev === "preview" ? "full" : "preview"));
      } else if (event.key === "?") {
        if (mode === "full") {
          event.preventDefault();
          setShortcutsOpen((prev) => !prev);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeStoryId, focusSidebarSearch, mode, stories]);

  const storyContext: StoryContext | null = useMemo(() => {
    if (!activeStory) return null;
    return {
      id: activeStory.id,
      title: activeStory.title,
      name: activeStory.name,
      theme,
      viewport,
      args,
      logAction,
    };
  }, [activeStory, theme, viewport, args, logAction]);

  const runtimeValue: DecoratorRuntimeValue | null = useMemo(() => {
    if (!activeLoadedStory || !storyContext) return null;
    return {
      decorators: setup.decorators ?? [],
      fn: activeLoadedStory.fn,
      args,
      context: storyContext,
    };
  }, [setup.decorators, activeLoadedStory, args, storyContext]);

  const a11yErrorCount = useMemo(() => {
    if (!a11yResult) return 0;
    return a11yResult.findings.filter((finding) => finding.severity === "error").length;
  }, [a11yResult]);

  const isPreview = mode === "preview";
  const storyResetKey = `${activeStoryId ?? "none"}-${activeLoadedStory?.storyId ?? "idle"}`;
  const activeLayout: StoryLayoutMode = activeLoadedStory?.layout ?? "padded";

  let stageContent: ReactNode;
  if (stories.length === 0) {
    stageContent = (
      <div {...stylex.props(shellStyles.stateCardWrap)}>
        <div {...stylex.props(shellStyles.emptyState)}>
          <strong>No stories discovered</strong>
          <span>Create a *.stories.tsx file under src/ to start previewing components.</span>
        </div>
      </div>
    );
  } else if (activeLoadError) {
    stageContent = (
      <div {...stylex.props(shellStyles.stateCardWrap)}>
        <div role="alert" {...stylex.props(shellStyles.errorCard)}>
          <div {...stylex.props(shellStyles.errorTitle)}>
            <AlertTriangle size={15} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
            <span>Failed to load story</span>
          </div>
          <pre {...stylex.props(shellStyles.errorMessage)}>{activeLoadError}</pre>
        </div>
      </div>
    );
  } else if (isLoadingStory || !runtimeValue) {
    stageContent = (
      <div {...stylex.props(shellStyles.stateCardWrap)}>
        <div {...stylex.props(shellStyles.emptyState)}>
          <span>Loading story...</span>
        </div>
      </div>
    );
  } else {
    stageContent = (
      <DecoratorRuntimeContext value={runtimeValue}>
        <DecoratedStoryRoot />
      </DecoratorRuntimeContext>
    );
  }

  return (
    <div {...stylex.props(shellStyles.workbench, isResizing && shellStyles.workbenchResizing)}>
      {!isPreview && sidebarOpen ? (
        <StoryboardSidebar
          brandTitle={brandTitle}
          stories={stories}
          activeStoryId={activeStoryId}
          searchQuery={searchQuery}
          searchInputRef={searchInputRef}
          onSearchChange={setSearchQuery}
          onSelectStory={handleSelectStory}
        />
      ) : null}

      <div {...stylex.props(shellStyles.mainColumn)}>
        {!isPreview ? (
          <StoryboardToolbar
            activeStory={activeStory}
            description={activeLoadedStory?.description}
            sidebarOpen={sidebarOpen}
            onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
            viewport={viewport}
            customWidth={customWidth}
            measuredWidth={measuredWidth}
            onSelectViewport={handleSelectViewport}
            onResetCustomWidth={() => setCustomWidth(null)}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            addonsOpen={addonsOpen}
            onToggleAddons={() => setAddonsOpen((prev) => !prev)}
            a11yErrorCount={a11yErrorCount}
            actionCount={actions.length}
            onEnterPreview={() => setMode("preview")}
            shortcutsOpen={shortcutsOpen}
            onSetShortcutsOpen={setShortcutsOpen}
          />
        ) : null}

        <CanvasFrame
          viewport={viewport}
          customWidth={customWidth}
          measuredWidth={measuredWidth}
          layout={activeLayout}
          isPreview={isPreview}
          storyResetKey={storyResetKey}
          canvasRef={canvasRef}
          onCustomWidthChange={setCustomWidth}
          onResizingChange={setIsResizing}
          onExitPreview={() => setMode("full")}
        >
          {stageContent}
        </CanvasFrame>

        {!isPreview && addonsOpen ? (
          <AddonsPanel
            activeTab={activeAddonTab}
            onSelectTab={setActiveAddonTab}
            onClose={() => setAddonsOpen(false)}
            argTypes={activeLoadedStory?.argTypes ?? {}}
            args={args}
            onArgChange={handleArgChange}
            onResetArgs={handleResetArgs}
            actions={actions}
            onClearActions={handleClearActions}
            a11yResult={a11yResult}
            onRerunA11y={runAuditNow}
          />
        ) : null}
      </div>
    </div>
  );
}
