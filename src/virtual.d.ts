declare module "virtual:storyboard:manifest" {
  import type { StoryboardSetupModule, StoryEntry } from "./types";

  export const stories: readonly StoryEntry[];
  export const setupLoader: () => Promise<StoryboardSetupModule>;
}

declare module "virtual:stylex:runtime" {}
