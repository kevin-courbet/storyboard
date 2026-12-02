import * as stylex from "@stylexjs/stylex";
import {
  ChevronDown,
  ChevronRight,
  Component,
  Folder,
  FolderOpen,
  Layers,
  Search,
  X,
} from "lucide-react";
import { type RefObject, useId, useMemo, useState } from "react";
import type { StoryEntry } from "../types";
import { shellStyles } from "./styles";

interface StoryTreeGroup {
  readonly key: string;
  readonly label: string;
  readonly children: StoryTreeGroup[];
  readonly stories: StoryEntry[];
}

export interface StoryboardSidebarProps {
  readonly brandTitle: string;
  readonly stories: readonly StoryEntry[];
  readonly activeStoryId: string | null;
  readonly searchQuery: string;
  readonly searchInputRef: RefObject<HTMLInputElement | null>;
  readonly onSearchChange: (nextQuery: string) => void;
  readonly onSelectStory: (storyId: string) => void;
}

function getDepthStyle(depth: number) {
  if (depth <= 0) return shellStyles.depth0;
  if (depth === 1) return shellStyles.depth1;
  if (depth === 2) return shellStyles.depth2;
  if (depth === 3) return shellStyles.depth3;
  return shellStyles.depth4;
}

function buildStoryTree(entries: readonly StoryEntry[]): StoryTreeGroup {
  const root: StoryTreeGroup = { key: "", label: "", children: [], stories: [] };

  for (const story of entries) {
    let cursor = root;
    const segments = story.groupPath.length > 0 ? story.groupPath : ["Stories"];
    let pathAcc = "";

    for (const rawSeg of segments) {
      const seg = rawSeg.trim();
      if (seg.length === 0) continue;
      pathAcc = pathAcc.length > 0 ? `${pathAcc}/${seg}` : seg;
      let nextGroup = cursor.children.find((child) => child.key === pathAcc);
      if (!nextGroup) {
        nextGroup = { key: pathAcc, label: seg, children: [], stories: [] };
        cursor.children.push(nextGroup);
      }
      cursor = nextGroup;
    }

    cursor.stories.push(story);
  }

  return root;
}

function countGroupStories(group: StoryTreeGroup): number {
  let total = group.stories.length;
  for (const child of group.children) {
    total += countGroupStories(child);
  }
  return total;
}

interface TreeBranchProps {
  readonly group: StoryTreeGroup;
  readonly depth: number;
  readonly activeStoryId: string | null;
  readonly collapsedKeys: ReadonlySet<string>;
  readonly forceExpanded: boolean;
  readonly onToggleGroup: (groupKey: string) => void;
  readonly onSelectStory: (storyId: string) => void;
}

function TreeBranch({
  group,
  depth,
  activeStoryId,
  collapsedKeys,
  forceExpanded,
  onToggleGroup,
  onSelectStory,
}: TreeBranchProps) {
  const isExpanded = forceExpanded || !collapsedKeys.has(group.key);
  const storyCount = countGroupStories(group);
  const depthStyle = getDepthStyle(depth);
  const childDepthStyle = getDepthStyle(depth + 1);

  return (
    <li>
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => onToggleGroup(group.key)}
        {...stylex.props(shellStyles.groupButton, depthStyle)}
      >
        {isExpanded ? (
          <ChevronDown size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
        ) : (
          <ChevronRight size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
        )}
        {isExpanded ? (
          <FolderOpen size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
        ) : (
          <Folder size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
        )}
        <span {...stylex.props(shellStyles.groupLabel)}>{group.label}</span>
        <span {...stylex.props(shellStyles.groupCount)}>{storyCount}</span>
      </button>

      {isExpanded ? (
        <ul {...stylex.props(shellStyles.treeList)}>
          {group.children.map((childGroup) => (
            <TreeBranch
              key={childGroup.key}
              group={childGroup}
              depth={depth + 1}
              activeStoryId={activeStoryId}
              collapsedKeys={collapsedKeys}
              forceExpanded={forceExpanded}
              onToggleGroup={onToggleGroup}
              onSelectStory={onSelectStory}
            />
          ))}
          {group.stories.map((story) => {
            const isActive = story.id === activeStoryId;
            return (
              <li key={story.id}>
                <button
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => onSelectStory(story.id)}
                  {...stylex.props(
                    shellStyles.storyItem,
                    childDepthStyle,
                    isActive && shellStyles.storyItemActive,
                  )}
                >
                  <Component size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
                  <span {...stylex.props(shellStyles.storyItemLabel)}>{story.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </li>
  );
}

export function StoryboardSidebar({
  brandTitle,
  stories,
  activeStoryId,
  searchQuery,
  searchInputRef,
  onSearchChange,
  onSelectStory,
}: StoryboardSidebarProps) {
  const searchInputId = useId();
  const [collapsedKeys, setCollapsedKeys] = useState<ReadonlySet<string>>(() => new Set());

  const trimmedQuery = searchQuery.trim().toLowerCase();

  const filteredStories = useMemo(() => {
    if (trimmedQuery.length === 0) return stories;
    return stories.filter((story) => {
      const haystack = `${story.title} ${story.groupPath.join(" ")} ${story.name}`.toLowerCase();
      return haystack.includes(trimmedQuery);
    });
  }, [stories, trimmedQuery]);

  const treeRoot = useMemo(() => buildStoryTree(filteredStories), [filteredStories]);

  const handleToggleGroup = (groupKey: string) => {
    setCollapsedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) {
        next.delete(groupKey);
      } else {
        next.add(groupKey);
      }
      return next;
    });
  };

  return (
    <aside
      data-storyboard-shell="true"
      aria-label="Stories navigation"
      {...stylex.props(shellStyles.sidebar)}
    >
      <div {...stylex.props(shellStyles.sidebarHeader)}>
        <div {...stylex.props(shellStyles.brandRow)}>
          <span aria-hidden="true" {...stylex.props(shellStyles.brandMark)}>
            <Layers size={14} {...stylex.props(shellStyles.icon)} />
          </span>
          <span {...stylex.props(shellStyles.brandTitle)}>{brandTitle}</span>
        </div>
        <span
          aria-label={`${stories.length} stories`}
          title={`${stories.length} stories`}
          {...stylex.props(shellStyles.countBadge)}
        >
          {stories.length}
        </span>
      </div>

      <div {...stylex.props(shellStyles.searchBox)}>
        <div {...stylex.props(shellStyles.searchFieldWrap)}>
          <label htmlFor={searchInputId} {...stylex.props(shellStyles.srOnly)}>
            Filter stories
          </label>
          <Search
            size={13}
            aria-hidden="true"
            {...stylex.props(shellStyles.icon, shellStyles.searchIcon)}
          />
          <input
            ref={searchInputRef}
            id={searchInputId}
            type="text"
            value={searchQuery}
            placeholder="Filter stories..."
            aria-label="Filter stories"
            onChange={(event) => onSearchChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                if (searchQuery.length > 0) {
                  event.preventDefault();
                  onSearchChange("");
                } else {
                  event.currentTarget.blur();
                }
              }
            }}
            {...stylex.props(shellStyles.searchInput)}
          />
          {searchQuery.length > 0 ? (
            <button
              type="button"
              aria-label="Clear filter"
              onClick={() => {
                onSearchChange("");
                searchInputRef.current?.focus();
              }}
              {...stylex.props(shellStyles.searchClearBtn)}
            >
              <X size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
            </button>
          ) : (
            <kbd aria-hidden="true" {...stylex.props(shellStyles.searchHintKbd)}>
              /
            </kbd>
          )}
        </div>
      </div>

      <nav aria-label="Story tree" {...stylex.props(shellStyles.navScroll)}>
        {filteredStories.length === 0 ? (
          <div {...stylex.props(shellStyles.sidebarEmpty)}>
            <span>No stories match your filter.</span>
            {searchQuery.length > 0 ? (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                {...stylex.props(shellStyles.toolBtn)}
              >
                Clear search
              </button>
            ) : null}
          </div>
        ) : (
          <ul {...stylex.props(shellStyles.treeList)}>
            {treeRoot.children.map((group) => (
              <TreeBranch
                key={group.key}
                group={group}
                depth={0}
                activeStoryId={activeStoryId}
                collapsedKeys={collapsedKeys}
                forceExpanded={trimmedQuery.length > 0}
                onToggleGroup={handleToggleGroup}
                onSelectStory={onSelectStory}
              />
            ))}
            {treeRoot.stories.map((story) => {
              const isActive = story.id === activeStoryId;
              return (
                <li key={story.id}>
                  <button
                    type="button"
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => onSelectStory(story.id)}
                    {...stylex.props(
                      shellStyles.storyItem,
                      shellStyles.depth0,
                      isActive && shellStyles.storyItemActive,
                    )}
                  >
                    <Component size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
                    <span {...stylex.props(shellStyles.storyItemLabel)}>{story.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      <div {...stylex.props(shellStyles.sidebarFooter)}>
        <span {...stylex.props(shellStyles.footerShortcut)}>
          <kbd {...stylex.props(shellStyles.kbd)}>[</kbd>
          <span>Sidebar</span>
        </span>
        <span {...stylex.props(shellStyles.footerShortcut)}>
          <kbd {...stylex.props(shellStyles.kbd)}>C</kbd>
          <span>Addons</span>
        </span>
        <span {...stylex.props(shellStyles.footerShortcut)}>
          <kbd {...stylex.props(shellStyles.kbd)}>F</kbd>
          <span>Preview</span>
        </span>
      </div>
    </aside>
  );
}
