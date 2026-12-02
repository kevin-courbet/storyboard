import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { setupLoader, stories } from "virtual:storyboard:manifest";
import { StoryboardWorkbench } from "./shell/workbench";

if (import.meta.env.DEV) {
  void import("virtual:stylex:runtime");
}

const rootElement = document.getElementById("root");
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <StoryboardWorkbench stories={stories} setupLoader={setupLoader} />
    </StrictMode>,
  );
}
