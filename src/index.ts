import { runA11yAudit } from "./a11y-audit";
import type { StoryMeta } from "./types";

export type {
  A11yAuditResult,
  A11yFinding,
  ActionLogEntry,
  ArgControl,
  ArgControlBoolean,
  ArgControlNumber,
  ArgControlSelect,
  ArgControlText,
  StoryboardSetupModule,
  StoryContext,
  StoryDecorator,
  StoryEntry,
  StoryFn,
  StoryLayoutMode,
  StoryMeta,
  StoryModule,
  StoryParameters,
  StoryThemeMode,
  StoryViewportId,
} from "./types";

export { runA11yAudit };

export function defineStoryMeta<TArgs = Record<string, unknown>>(
  meta: StoryMeta<TArgs>,
): StoryMeta<TArgs> {
  return meta;
}
