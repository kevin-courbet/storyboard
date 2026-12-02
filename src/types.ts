import type { ComponentType, ReactNode } from "react";

export type StoryViewportId = "responsive" | "desktop" | "tablet" | "mobile";
export type StoryLayoutMode = "padded" | "fullscreen" | "centered";
export type StoryThemeMode = "light" | "dark";

export interface ArgControlBoolean {
  readonly control: "boolean";
  readonly label?: string;
  readonly description?: string;
}

export interface ArgControlText {
  readonly control: "text";
  readonly label?: string;
  readonly description?: string;
  readonly placeholder?: string;
}

export interface ArgControlNumber {
  readonly control: "number";
  readonly label?: string;
  readonly description?: string;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
}

export interface ArgControlSelect {
  readonly control: "select" | "radio";
  readonly options: readonly string[];
  readonly label?: string;
  readonly description?: string;
}

export type ArgControl = ArgControlBoolean | ArgControlText | ArgControlNumber | ArgControlSelect;

export interface StoryParameters {
  readonly layout?: StoryLayoutMode;
  readonly viewport?: StoryViewportId;
  readonly description?: string;
}

export interface StoryMeta<TArgs = Record<string, unknown>> {
  readonly title: string;
  readonly description?: string;
  readonly args?: Partial<TArgs>;
  readonly argTypes?: Record<string, ArgControl>;
  readonly parameters?: StoryParameters;
}

export interface StoryContext<TArgs = Record<string, unknown>> {
  readonly id: string;
  readonly title: string;
  readonly name: string;
  readonly theme: StoryThemeMode;
  readonly viewport: StoryViewportId;
  readonly args: TArgs;
  readonly logAction: (name: string, payload?: unknown) => void;
}

export type StoryDecorator = (StoryComponent: ComponentType, context: StoryContext) => ReactNode;

export type StoryFn<TArgs = Record<string, unknown>> = ((
  args: TArgs,
  context: StoryContext<TArgs>,
) => ReactNode) & {
  storyName?: string;
  args?: Partial<TArgs>;
  argTypes?: Record<string, ArgControl>;
  parameters?: StoryParameters;
};

export interface StoryModule {
  readonly default?: StoryMeta;
  readonly [exportName: string]: unknown;
}

export interface StoryEntry {
  readonly id: string;
  readonly exportName: string;
  readonly filePath: string;
  readonly title: string;
  readonly groupPath: readonly string[];
  readonly name: string;
  readonly loader: () => Promise<StoryModule>;
}

export interface StoryboardSetupModule {
  readonly decorators?: readonly StoryDecorator[];
  readonly applyTheme?: (theme: StoryThemeMode) => (() => void) | undefined;
  readonly defaultTheme?: StoryThemeMode;
  readonly brandTitle?: string;
}

export interface ActionLogEntry {
  readonly id: string;
  readonly timestamp: string;
  readonly name: string;
  readonly payload: string;
}

export interface A11yFinding {
  readonly id: string;
  readonly severity: "error" | "warning";
  readonly rule: string;
  readonly message: string;
  readonly selector: string;
  readonly element?: HTMLElement;
}

export interface A11yAuditResult {
  readonly checkedAt: string;
  readonly focusableCount: number;
  readonly findings: readonly A11yFinding[];
}
