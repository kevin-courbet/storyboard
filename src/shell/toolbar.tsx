import * as stylex from "@stylexjs/stylex";
import {
  Check,
  ChevronRight,
  CircleHelp,
  Link2,
  Maximize2,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Tablet,
} from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import type { StoryEntry, StoryThemeMode, StoryViewportId } from "../types";
import { shellStyles } from "./styles";

export interface StoryboardToolbarProps {
  readonly activeStory: StoryEntry | null;
  readonly description?: string;
  readonly sidebarOpen: boolean;
  readonly onToggleSidebar: () => void;
  readonly viewport: StoryViewportId;
  readonly customWidth: number | null;
  readonly measuredWidth: number;
  readonly onSelectViewport: (nextViewport: StoryViewportId) => void;
  readonly onResetCustomWidth: () => void;
  readonly theme: StoryThemeMode;
  readonly onToggleTheme: () => void;
  readonly addonsOpen: boolean;
  readonly onToggleAddons: () => void;
  readonly a11yErrorCount: number;
  readonly actionCount: number;
  readonly onEnterPreview: () => void;
  readonly shortcutsOpen: boolean;
  readonly onSetShortcutsOpen: (open: boolean) => void;
}

interface ViewportOption {
  readonly id: StoryViewportId;
  readonly label: string;
  readonly hint: string;
}

const VIEWPORT_OPTIONS: readonly ViewportOption[] = [
  { id: "responsive", label: "Responsive", hint: "Responsive (100%)" },
  { id: "desktop", label: "Desktop", hint: "Desktop (1280px)" },
  { id: "tablet", label: "Tablet", hint: "Tablet (820px)" },
  { id: "mobile", label: "Mobile", hint: "Mobile (390px)" },
];

const SHORTCUT_ITEMS: readonly { readonly label: string; readonly keys: readonly string[] }[] = [
  { label: "Toggle sidebar", keys: ["["] },
  { label: "Toggle addons drawer", keys: ["C"] },
  { label: "Fullscreen preview", keys: ["F"] },
  { label: "Focus story search", keys: ["⌘K", "/"] },
  { label: "Previous story", keys: ["Alt", "↑"] },
  { label: "Next story", keys: ["Alt", "↓"] },
  { label: "Keyboard shortcuts", keys: ["?"] },
];

function renderViewportIcon(viewportId: StoryViewportId) {
  if (viewportId === "desktop") {
    return <Monitor size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />;
  }
  if (viewportId === "tablet") {
    return <Tablet size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />;
  }
  if (viewportId === "mobile") {
    return <Smartphone size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />;
  }
  return <Maximize2 size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />;
}

async function copyCurrentUrl(): Promise<boolean> {
  const url = window.location.href;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(url);
      return true;
    }
  } catch {
    // Fall back to execCommand copy below if clipboard permission is unavailable.
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = url;
    textarea.setAttribute("readonly", "true");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function StoryboardToolbar({
  activeStory,
  description,
  sidebarOpen,
  onToggleSidebar,
  viewport,
  customWidth,
  measuredWidth,
  onSelectViewport,
  onResetCustomWidth,
  theme,
  onToggleTheme,
  addonsOpen,
  onToggleAddons,
  a11yErrorCount,
  actionCount,
  onEnterPreview,
  shortcutsOpen,
  onSetShortcutsOpen,
}: StoryboardToolbarProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const shortcutsAnchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!shortcutsOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      const anchor = shortcutsAnchorRef.current;
      if (anchor && event.target instanceof Node && !anchor.contains(event.target)) {
        onSetShortcutsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onSetShortcutsOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [shortcutsOpen, onSetShortcutsOpen]);

  const handleCopyLink = () => {
    void copyCurrentUrl().then((ok) => {
      if (!ok) return;
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 1800);
    });
  };

  const displayWidth = measuredWidth > 0 ? `${Math.round(measuredWidth)}px` : "--";
  const nextThemeLabel = theme === "dark" ? "Switch to light theme" : "Switch to dark theme";

  let addonsBadge: { readonly count: number; readonly tone: "danger" | "neutral" } | null = null;
  if (a11yErrorCount > 0) {
    addonsBadge = { count: a11yErrorCount, tone: "danger" };
  } else if (actionCount > 0) {
    addonsBadge = { count: actionCount, tone: "neutral" };
  }

  return (
    <header data-storyboard-shell="true" {...stylex.props(shellStyles.toolbar)}>
      <div {...stylex.props(shellStyles.toolbarLeft)}>
        <button
          type="button"
          aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
          aria-expanded={sidebarOpen}
          title={sidebarOpen ? "Collapse sidebar ([)" : "Expand sidebar ([)"}
          onClick={onToggleSidebar}
          {...stylex.props(shellStyles.toolBtn, shellStyles.toolBtnGhost, shellStyles.toolBtnIcon)}
        >
          {sidebarOpen ? (
            <PanelLeftClose size={15} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
          ) : (
            <PanelLeftOpen size={15} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
          )}
        </button>

        {activeStory ? (
          <nav aria-label="Active story" {...stylex.props(shellStyles.breadcrumbNav)}>
            {activeStory.groupPath.map((segment, index) => (
              <Fragment key={`${segment}-${String(index)}`}>
                <span {...stylex.props(shellStyles.breadcrumbGroup)}>{segment}</span>
                <ChevronRight
                  size={12}
                  aria-hidden="true"
                  {...stylex.props(shellStyles.icon, shellStyles.breadcrumbSep)}
                />
              </Fragment>
            ))}
            <span
              title={description ?? activeStory.name}
              {...stylex.props(shellStyles.breadcrumbName)}
            >
              {activeStory.name}
            </span>
            {description ? (
              <span title={description} {...stylex.props(shellStyles.breadcrumbDesc)}>
                {description}
              </span>
            ) : null}
          </nav>
        ) : (
          <span {...stylex.props(shellStyles.breadcrumbName)}>No story selected</span>
        )}
      </div>

      <div {...stylex.props(shellStyles.toolbarRight)}>
        <div role="group" aria-label="Viewport size" {...stylex.props(shellStyles.segmentedGroup)}>
          {VIEWPORT_OPTIONS.map((option) => {
            const isSelected = customWidth === null && viewport === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isSelected}
                aria-label={option.hint}
                title={option.hint}
                onClick={() => onSelectViewport(option.id)}
                {...stylex.props(
                  shellStyles.segmentedBtn,
                  isSelected && shellStyles.segmentedBtnActive,
                )}
              >
                {renderViewportIcon(option.id)}
                <span {...stylex.props(shellStyles.viewportBtnLabel)}>{option.label}</span>
              </button>
            );
          })}
        </div>

        {customWidth !== null ? (
          <button
            type="button"
            aria-label={`Custom canvas width ${displayWidth}. Click to reset to preset`}
            title="Custom width — click to reset to preset"
            onClick={onResetCustomWidth}
            {...stylex.props(shellStyles.widthReadout, shellStyles.widthReadoutCustom)}
          >
            {displayWidth}
          </button>
        ) : (
          <span
            aria-label={`Canvas width ${displayWidth}`}
            title="Live measured canvas width"
            {...stylex.props(shellStyles.widthReadout)}
          >
            {displayWidth}
          </span>
        )}

        <span aria-hidden="true" {...stylex.props(shellStyles.toolbarDivider)} />

        <button
          type="button"
          aria-label={nextThemeLabel}
          title={nextThemeLabel}
          onClick={onToggleTheme}
          {...stylex.props(shellStyles.toolBtn)}
        >
          {theme === "dark" ? (
            <Moon size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
          ) : (
            <Sun size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
          )}
          <span {...stylex.props(shellStyles.toolBtnLabel)}>
            {theme === "dark" ? "Dark" : "Light"}
          </span>
        </button>

        <button
          type="button"
          aria-label={copied ? "Link copied" : "Copy story link"}
          title={copied ? "Link copied" : "Copy story link"}
          onClick={handleCopyLink}
          {...stylex.props(
            shellStyles.toolBtn,
            shellStyles.toolBtnIcon,
            copied && shellStyles.toolBtnSuccess,
          )}
        >
          {copied ? (
            <Check size={14} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
          ) : (
            <Link2 size={14} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
          )}
        </button>

        <div ref={shortcutsAnchorRef} {...stylex.props(shellStyles.popoverAnchor)}>
          <button
            type="button"
            aria-label="Keyboard shortcuts"
            aria-expanded={shortcutsOpen}
            aria-haspopup="dialog"
            title="Keyboard shortcuts (?)"
            onClick={() => onSetShortcutsOpen(!shortcutsOpen)}
            {...stylex.props(
              shellStyles.toolBtn,
              shellStyles.toolBtnIcon,
              shortcutsOpen && shellStyles.toolBtnActive,
            )}
          >
            <CircleHelp size={14} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
          </button>

          {shortcutsOpen ? (
            <div
              role="dialog"
              aria-label="Keyboard shortcuts"
              {...stylex.props(shellStyles.shortcutsPopover)}
            >
              <span {...stylex.props(shellStyles.shortcutsTitle)}>Keyboard shortcuts</span>
              <ul {...stylex.props(shellStyles.shortcutsList)}>
                {SHORTCUT_ITEMS.map((item) => (
                  <li key={item.label} {...stylex.props(shellStyles.shortcutsRow)}>
                    <span>{item.label}</span>
                    <span {...stylex.props(shellStyles.shortcutsKeys)}>
                      {item.keys.map((keyLabel) => (
                        <kbd key={keyLabel} {...stylex.props(shellStyles.kbd)}>
                          {keyLabel}
                        </kbd>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          aria-expanded={addonsOpen}
          aria-label="Toggle addons drawer"
          title="Toggle addons drawer (C)"
          onClick={onToggleAddons}
          {...stylex.props(shellStyles.toolBtn, addonsOpen && shellStyles.toolBtnActive)}
        >
          <SlidersHorizontal size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
          <span {...stylex.props(shellStyles.toolBtnLabel)}>Addons</span>
          {addonsBadge ? (
            <span
              {...stylex.props(
                shellStyles.pillBadge,
                addonsBadge.tone === "danger" ? shellStyles.pillDanger : shellStyles.pillNeutral,
              )}
            >
              {addonsBadge.count}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          aria-label="Enter fullscreen preview"
          title="Fullscreen preview (F)"
          onClick={onEnterPreview}
          {...stylex.props(shellStyles.toolBtn, shellStyles.toolBtnIcon)}
        >
          <Maximize2 size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
        </button>
      </div>
    </header>
  );
}
