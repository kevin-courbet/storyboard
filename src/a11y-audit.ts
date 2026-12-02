import type { A11yAuditResult, A11yFinding } from "./types";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  'input:not([disabled]):not([type="hidden"])',
  "select:not([disabled])",
  "textarea:not([disabled])",
  "iframe",
  "summary",
  '[tabindex]:not([tabindex="-1"])',
  '[contenteditable]:not([contenteditable="false"])',
].join(", ");

const BUTTON_SELECTOR = [
  "button",
  '[role="button"]',
  'input[type="button"]',
  'input[type="submit"]',
  'input[type="reset"]',
].join(", ");

const FORM_CONTROL_SELECTOR = [
  'input:not([type="hidden"]):not([type="button"]):not([type="submit"]):not([type="reset"])',
  "select",
  "textarea",
].join(", ");

const TARGET_SIZE_SELECTOR = [
  "button",
  "a[href]",
  '[role="button"]',
  '[role="menuitem"]',
  '[role="tab"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="radio"]',
  'input:not([type="hidden"])',
  "select",
].join(", ");

const PORTAL_SELECTOR = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';
const HEADING_SELECTOR = 'h1, h2, h3, h4, h5, h6, [role="heading"][aria-level]';
const SKIP_CONTRAST_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "SVG", "TEMPLATE", "OPTION"]);
const MIN_TARGET_PX = 23.5;
const MAX_CONTRAST_FINDINGS = 25;

interface RgbaColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}

interface ColorResolver {
  resolve: (cssColor: string) => RgbaColor | null;
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function clampAlpha(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function parseRgbString(cssColor: string): RgbaColor | null {
  const trimmed = cssColor.trim().toLowerCase();
  if (trimmed === "transparent") {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  // Matches rgb(r, g, b), rgba(r, g, b, a), rgb(r g b), rgb(r g b / a)
  const match =
    /^rgba?\(\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)\s*[,\s]\s*([0-9.]+%?)(?:\s*[,/]\s*([0-9.]+%?))?\s*\)$/.exec(
      trimmed,
    );
  if (!match) {
    return null;
  }

  const parseChannel = (raw: string | undefined): number => {
    if (!raw) {
      return 0;
    }
    if (raw.endsWith("%")) {
      return clampByte((Number.parseFloat(raw) / 100) * 255);
    }
    return clampByte(Number.parseFloat(raw));
  };

  const parseAlpha = (raw: string | undefined): number => {
    if (!raw) {
      return 1;
    }
    if (raw.endsWith("%")) {
      return clampAlpha(Number.parseFloat(raw) / 100);
    }
    return clampAlpha(Number.parseFloat(raw));
  };

  return {
    r: parseChannel(match[1]),
    g: parseChannel(match[2]),
    b: parseChannel(match[3]),
    a: parseAlpha(match[4]),
  };
}

function createColorResolver(doc: Document): ColorResolver {
  const cache = new Map<string, RgbaColor | null>();
  let ctx: CanvasRenderingContext2D | null | undefined;

  const getContext = (): CanvasRenderingContext2D | null => {
    if (ctx !== undefined) {
      return ctx;
    }
    try {
      const canvas = doc.createElement("canvas");
      canvas.width = 1;
      canvas.height = 1;
      ctx = canvas.getContext("2d", { willReadFrequently: true });
    } catch {
      ctx = null;
    }
    return ctx;
  };

  const resolve = (cssColor: string): RgbaColor | null => {
    const key = cssColor.trim();
    if (key.length === 0) {
      return null;
    }
    if (cache.has(key)) {
      return cache.get(key) ?? null;
    }

    const parsedRgb = parseRgbString(key);
    if (parsedRgb !== null) {
      cache.set(key, parsedRgb);
      return parsedRgb;
    }

    const context = getContext();
    if (!context) {
      cache.set(key, null);
      return null;
    }

    // Use a sentinel so invalid colors don't silently reuse the previous fillStyle.
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = "rgba(1, 2, 3, 0)";
    context.fillStyle = key;
    if (context.fillStyle === "rgba(1, 2, 3, 0)" && key !== "rgba(1, 2, 3, 0)") {
      cache.set(key, null);
      return null;
    }

    context.fillRect(0, 0, 1, 1);
    const data = context.getImageData(0, 0, 1, 1).data;
    const r = data[0] ?? 0;
    const g = data[1] ?? 0;
    const b = data[2] ?? 0;
    const aByte = data[3] ?? 0;
    const resolved: RgbaColor = { r, g, b, a: aByte / 255 };
    cache.set(key, resolved);
    return resolved;
  };

  return { resolve };
}

function compositeOver(fg: RgbaColor, bg: RgbaColor): RgbaColor {
  const alpha = clampAlpha(fg.a);
  if (alpha >= 0.999) {
    return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
  }
  const outAlpha = alpha + bg.a * (1 - alpha);
  if (outAlpha <= 0) {
    return { r: 0, g: 0, b: 0, a: 0 };
  }
  return {
    r: (fg.r * alpha + bg.r * bg.a * (1 - alpha)) / outAlpha,
    g: (fg.g * alpha + bg.g * bg.a * (1 - alpha)) / outAlpha,
    b: (fg.b * alpha + bg.b * bg.a * (1 - alpha)) / outAlpha,
    a: outAlpha,
  };
}

function toLinearChannel(byteValue: number): number {
  const srgb = Math.max(0, Math.min(1, byteValue / 255));
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(color: RgbaColor): number {
  const r = toLinearChannel(color.r);
  const g = toLinearChannel(color.g);
  const b = toLinearChannel(color.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function computeContrastRatio(fg: RgbaColor, bg: RgbaColor): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function formatHex(color: RgbaColor): string {
  const hexByte = (value: number): string => clampByte(value).toString(16).padStart(2, "0");
  return `#${hexByte(color.r)}${hexByte(color.g)}${hexByte(color.b)}`;
}

function getDefaultBackdrop(doc: Document): RgbaColor {
  const scheme = window.getComputedStyle(doc.documentElement).colorScheme;
  if (scheme.trim().startsWith("dark")) {
    return { r: 12, g: 12, b: 14, a: 1 };
  }
  return { r: 255, g: 255, b: 255, a: 1 };
}

function resolveEffectiveBackground(
  element: HTMLElement,
  resolver: ColorResolver,
): RgbaColor | null {
  const layers: RgbaColor[] = [];
  let current: HTMLElement | null = element;
  let base: RgbaColor | null = null;

  while (current !== null) {
    const style = window.getComputedStyle(current);
    if (style.backgroundImage && style.backgroundImage !== "none") {
      return null;
    }

    const bg = resolver.resolve(style.backgroundColor);
    const opacity = clampAlpha(Number.parseFloat(style.opacity || "1"));

    if (bg && bg.a > 0) {
      const effectiveLayer: RgbaColor = {
        r: bg.r,
        g: bg.g,
        b: bg.b,
        a: clampAlpha(bg.a * opacity),
      };
      if (effectiveLayer.a >= 0.995) {
        base = { r: effectiveLayer.r, g: effectiveLayer.g, b: effectiveLayer.b, a: 1 };
        break;
      }
      layers.push(effectiveLayer);
    }

    current = current.parentElement;
  }

  let composed = base ?? getDefaultBackdrop(element.ownerDocument);
  for (let i = layers.length - 1; i >= 0; i -= 1) {
    const layer = layers[i];
    if (layer) {
      composed = compositeOver(layer, composed);
    }
  }

  return composed;
}

function isDisabledOrInert(element: HTMLElement): boolean {
  if (
    element.hasAttribute("disabled") ||
    element.getAttribute("aria-disabled") === "true" ||
    element.closest('[aria-disabled="true"], [disabled], fieldset[disabled]') !== null
  ) {
    return true;
  }
  return false;
}

function hasDirectVisibleText(element: HTMLElement): boolean {
  for (const child of element.childNodes) {
    if (child.nodeType === Node.TEXT_NODE && (child.textContent?.trim().length ?? 0) > 0) {
      return true;
    }
  }
  if (element instanceof HTMLInputElement) {
    return (
      element.type !== "hidden" &&
      element.type !== "checkbox" &&
      element.type !== "radio" &&
      element.value.trim().length > 0
    );
  }
  if (element instanceof HTMLTextAreaElement) {
    return element.value.trim().length > 0;
  }
  if (element instanceof HTMLSelectElement) {
    return element.selectedOptions.length > 0;
  }
  return false;
}

function isElementVisible(element: HTMLElement): boolean {
  if (element.hidden || element.getAttribute("aria-hidden") === "true") {
    return false;
  }

  let current: HTMLElement | null = element;
  while (current !== null) {
    if (current.hidden || current.getAttribute("aria-hidden") === "true") {
      return false;
    }
    const style = window.getComputedStyle(current);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      style.visibility === "collapse"
    ) {
      return false;
    }
    current = current.parentElement;
  }

  return true;
}

function getTextExcludingAriaHidden(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? "";
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return "";
  }

  const el = node as Element;
  if (el.getAttribute("aria-hidden") === "true") {
    return "";
  }
  if (el instanceof HTMLElement && el.hidden) {
    return "";
  }

  if (el.tagName === "IMG") {
    return el.getAttribute("alt") ?? "";
  }

  const ariaLabel = el.getAttribute("aria-label");
  if (ariaLabel && ariaLabel.trim().length > 0) {
    return ariaLabel;
  }

  let result = "";
  for (const child of el.childNodes) {
    result += ` ${getTextExcludingAriaHidden(child)}`;
  }
  return result;
}

function getLabelledByText(element: HTMLElement): string {
  const rawIds = element.getAttribute("aria-labelledby");
  if (!rawIds) {
    return "";
  }
  const doc = element.ownerDocument;
  const parts: string[] = [];
  for (const id of rawIds.trim().split(/\s+/)) {
    if (id.length === 0) {
      continue;
    }
    const referenced = doc.getElementById(id);
    if (referenced) {
      const text = referenced.textContent?.trim() ?? "";
      if (text.length > 0) {
        parts.push(text);
      }
    }
  }
  return parts.join(" ").trim();
}

function getAssociatedLabelText(element: HTMLElement): string {
  const doc = element.ownerDocument;
  const id = element.getAttribute("id");
  if (id && id.length > 0) {
    const labels = doc.querySelectorAll("label[for]");
    for (const label of labels) {
      if (label.getAttribute("for") === id) {
        const text = label.textContent?.trim() ?? "";
        if (text.length > 0) {
          return text;
        }
      }
    }
  }

  const wrappingLabel = element.closest("label");
  if (wrappingLabel) {
    const clone = wrappingLabel.cloneNode(true);
    if (clone instanceof HTMLElement) {
      for (const control of clone.querySelectorAll("input, select, textarea")) {
        control.remove();
      }
      const text = clone.textContent?.trim() ?? "";
      if (text.length > 0) {
        return text;
      }
    }
  }

  return "";
}

function getButtonAccessibleName(element: HTMLElement): string {
  const labelledBy = getLabelledByText(element);
  if (labelledBy.length > 0) {
    return labelledBy;
  }

  const ariaLabel = element.getAttribute("aria-label")?.trim() ?? "";
  if (ariaLabel.length > 0) {
    return ariaLabel;
  }

  if (element instanceof HTMLInputElement) {
    const value = element.value.trim();
    if (value.length > 0) {
      return value;
    }
  }

  const text = getTextExcludingAriaHidden(element).replace(/\s+/g, " ").trim();
  if (text.length > 0) {
    return text;
  }

  const title = element.getAttribute("title")?.trim() ?? "";
  if (title.length > 0) {
    return title;
  }

  return "";
}

function getFormControlAccessibleName(element: HTMLElement): string {
  const labelledBy = getLabelledByText(element);
  if (labelledBy.length > 0) {
    return labelledBy;
  }

  const ariaLabel = element.getAttribute("aria-label")?.trim() ?? "";
  if (ariaLabel.length > 0) {
    return ariaLabel;
  }

  return getAssociatedLabelText(element);
}

function describeSelector(element: HTMLElement): string {
  const tag = element.tagName.toLowerCase();
  const id = element.getAttribute("id");
  if (id && id.length > 0) {
    return `${tag}#${id}`;
  }

  const testId = element.getAttribute("data-testid");
  if (testId && testId.length > 0) {
    return `${tag}[data-testid="${testId}"]`;
  }

  const name = element.getAttribute("name");
  if (name && name.length > 0) {
    return `${tag}[name="${name}"]`;
  }

  const role = element.getAttribute("role");
  const ariaLabel = element.getAttribute("aria-label")?.trim();
  if (role && ariaLabel) {
    return `${tag}[role="${role}"][aria-label="${ariaLabel.slice(0, 32)}"]`;
  }
  if (ariaLabel) {
    return `${tag}[aria-label="${ariaLabel.slice(0, 32)}"]`;
  }
  if (role) {
    return `${tag}[role="${role}"]`;
  }

  const type = element.getAttribute("type");
  if (type && (tag === "input" || tag === "button")) {
    return `${tag}[type="${type}"]`;
  }

  const parent = element.parentElement;
  if (parent) {
    const siblings = Array.from(parent.children).filter(
      (child) => child.tagName === element.tagName,
    );
    if (siblings.length > 1) {
      const idx = siblings.indexOf(element) + 1;
      return `${parent.tagName.toLowerCase()} > ${tag}:nth-of-type(${idx})`;
    }
  }

  return tag;
}

function getHeadingLevel(element: HTMLElement): number | null {
  const tag = element.tagName.toUpperCase();
  if (tag.length === 2 && tag.startsWith("H")) {
    const parsed = Number(tag.slice(1));
    if (parsed >= 1 && parsed <= 6) {
      return parsed;
    }
  }

  if (element.getAttribute("role") === "heading") {
    const ariaLevel = Number(element.getAttribute("aria-level"));
    if (Number.isInteger(ariaLevel) && ariaLevel >= 1 && ariaLevel <= 6) {
      return ariaLevel;
    }
  }

  return null;
}

function collectAuditRoots(container: HTMLElement): readonly HTMLElement[] {
  const roots: HTMLElement[] = [container];
  const doc = container.ownerDocument;
  const portals = doc.body.querySelectorAll<HTMLElement>(PORTAL_SELECTOR);

  for (const portal of portals) {
    if (
      container.contains(portal) ||
      portal.contains(container) ||
      portal.closest("[data-storyboard-shell]") !== null
    ) {
      continue;
    }
    if (isElementVisible(portal)) {
      roots.push(portal);
    }
  }

  return roots;
}

function collectMatchingElements(roots: readonly HTMLElement[], selector: string): HTMLElement[] {
  const seen = new Set<HTMLElement>();
  const matched: HTMLElement[] = [];

  for (const root of roots) {
    if (root.matches(selector) && !seen.has(root)) {
      seen.add(root);
      matched.push(root);
    }
    for (const el of root.querySelectorAll<HTMLElement>(selector)) {
      if (!seen.has(el)) {
        seen.add(el);
        matched.push(el);
      }
    }
  }

  return matched;
}

export function runA11yAudit(container: HTMLElement): A11yAuditResult {
  const roots = collectAuditRoots(container);
  const findings: A11yFinding[] = [];
  let findingCounter = 0;

  const pushFinding = (
    severity: "error" | "warning",
    rule: string,
    message: string,
    element: HTMLElement,
  ): void => {
    findingCounter += 1;
    findings.push({
      id: `${rule}-${findingCounter}`,
      severity,
      rule,
      message,
      selector: describeSelector(element),
      element,
    });
  };

  // 1. Unlabeled buttons
  for (const button of collectMatchingElements(roots, BUTTON_SELECTOR)) {
    if (!isElementVisible(button)) {
      continue;
    }
    if (getButtonAccessibleName(button).length === 0) {
      pushFinding(
        "error",
        "button-name",
        "Button has no accessible name (add visible text, aria-label, aria-labelledby, or title).",
        button,
      );
    }
  }

  // 2. Unlabeled form controls & native number spinners
  for (const control of collectMatchingElements(roots, FORM_CONTROL_SELECTOR)) {
    if (!isElementVisible(control)) {
      continue;
    }
    if (getFormControlAccessibleName(control).length === 0) {
      pushFinding(
        "error",
        "form-label",
        "Form control has no associated <label>, aria-label, or aria-labelledby.",
        control,
      );
    }
    if (control instanceof HTMLInputElement && control.type === "number") {
      pushFinding(
        "warning",
        "number-input-spinner",
        'Avoid native <input type="number"> spinners; prefer type="text" with inputMode="numeric" or preset choices.',
        control,
      );
    }
  }

  // 3. Images without alt attribute
  for (const img of collectMatchingElements(roots, "img")) {
    if (!isElementVisible(img)) {
      continue;
    }
    const role = img.getAttribute("role");
    if (!img.hasAttribute("alt") && role !== "presentation" && role !== "none") {
      pushFinding(
        "error",
        "image-alt",
        'Image is missing an alt attribute (add descriptive text or alt="" for decorative images).',
        img,
      );
    }
  }

  // 4. Heading hierarchy skips
  let previousHeadingLevel = 0;
  for (const heading of collectMatchingElements(roots, HEADING_SELECTOR)) {
    if (!isElementVisible(heading)) {
      continue;
    }
    const level = getHeadingLevel(heading);
    if (level === null) {
      continue;
    }
    if (previousHeadingLevel > 0 && level > previousHeadingLevel + 1) {
      pushFinding(
        "warning",
        "heading-order",
        `Heading level skipped from h${previousHeadingLevel} to h${level}.`,
        heading,
      );
    }
    previousHeadingLevel = level;
  }

  // 5. Horizontal overflow on dialogs / popovers
  for (const overlay of collectMatchingElements(roots, PORTAL_SELECTOR)) {
    if (!isElementVisible(overlay)) {
      continue;
    }
    if (overlay.clientWidth > 0 && overlay.scrollWidth > overlay.clientWidth + 2) {
      pushFinding(
        "error",
        "horizontal-overflow",
        `Overlay overflows horizontally (${overlay.scrollWidth}px content inside ${overlay.clientWidth}px box).`,
        overlay,
      );
    }
  }

  // 6. Small click targets (< 24x24px, WCAG 2.2 SC 2.5.8)
  for (const target of collectMatchingElements(roots, TARGET_SIZE_SELECTOR)) {
    if (!isElementVisible(target)) {
      continue;
    }
    if (target.tagName === "A" && target.closest("p, li, blockquote") !== null) {
      continue;
    }
    const rect = target.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      continue;
    }
    if (rect.width <= 1 && rect.height <= 1) {
      continue;
    }
    if (rect.width < MIN_TARGET_PX || rect.height < MIN_TARGET_PX) {
      pushFinding(
        "warning",
        "target-size",
        `Interactive target is ${Math.round(rect.width)}x${Math.round(rect.height)}px (WCAG 2.2 minimum is 24x24px).`,
        target,
      );
    }
  }

  // 7. WCAG 2.2 AA color contrast (normal text >= 4.5:1, large text >= 3.0:1)
  const colorResolver = createColorResolver(container.ownerDocument);
  let contrastFindings = 0;

  for (const element of collectMatchingElements(roots, "*")) {
    if (contrastFindings >= MAX_CONTRAST_FINDINGS) {
      break;
    }
    if (SKIP_CONTRAST_TAGS.has(element.tagName)) {
      continue;
    }
    if (!isElementVisible(element) || isDisabledOrInert(element)) {
      continue;
    }
    if (!hasDirectVisibleText(element)) {
      continue;
    }

    const rect = element.getBoundingClientRect();
    if (rect.width <= 1 || rect.height <= 1) {
      continue;
    }

    const style = window.getComputedStyle(element);
    const opacity = clampAlpha(Number.parseFloat(style.opacity || "1"));
    const fontSize = Number.parseFloat(style.fontSize || "0");
    if (opacity === 0 || fontSize <= 0) {
      continue;
    }

    const fgRaw = colorResolver.resolve(style.color);
    if (!fgRaw || fgRaw.a === 0) {
      continue;
    }

    const effectiveBg = resolveEffectiveBackground(element, colorResolver);
    if (!effectiveBg) {
      continue;
    }

    const fgWithOpacity: RgbaColor = {
      r: fgRaw.r,
      g: fgRaw.g,
      b: fgRaw.b,
      a: clampAlpha(fgRaw.a * opacity),
    };
    const effectiveFg = compositeOver(fgWithOpacity, effectiveBg);
    const ratio = computeContrastRatio(effectiveFg, effectiveBg);

    const fontWeight = Number.parseInt(style.fontWeight || "400", 10);
    const isLargeText = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
    const requiredRatio = isLargeText ? 3.0 : 4.5;

    if (ratio < requiredRatio) {
      contrastFindings += 1;
      const severity: "error" | "warning" = ratio < 3.0 ? "error" : "warning";
      pushFinding(
        severity,
        "color-contrast",
        `Contrast ratio is ${ratio.toFixed(2)}:1 (WCAG AA requires ${requiredRatio.toFixed(1)}:1 for ${Math.round(fontSize)}px text; ${formatHex(effectiveFg)} on ${formatHex(effectiveBg)}).`,
        element,
      );
    }
  }

  // 8. Duplicate IDs
  const seenIds = new Set<string>();
  for (const element of collectMatchingElements(roots, "[id]")) {
    const id = element.getAttribute("id");
    if (!id || id.length === 0) {
      continue;
    }
    if (seenIds.has(id)) {
      pushFinding("error", "duplicate-id", `Duplicate DOM id "${id}" detected.`, element);
    } else {
      seenIds.add(id);
    }
  }

  // 9. Keyboard-focusable element count
  let focusableCount = 0;
  for (const focusable of collectMatchingElements(roots, FOCUSABLE_SELECTOR)) {
    if (isElementVisible(focusable)) {
      focusableCount += 1;
    }
  }

  return {
    checkedAt: new Date().toISOString(),
    focusableCount,
    findings,
  };
}
