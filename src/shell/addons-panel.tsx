import * as stylex from "@stylexjs/stylex";
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Crosshair,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { useId, useState } from "react";
import type {
  A11yAuditResult,
  A11yFinding,
  ActionLogEntry,
  ArgControl,
  ArgControlNumber,
} from "../types";
import { shellStyles } from "./styles";

export type AddonTabId = "controls" | "actions" | "a11y";

export interface AddonsPanelProps {
  readonly activeTab: AddonTabId;
  readonly onSelectTab: (tab: AddonTabId) => void;
  readonly onClose: () => void;
  readonly argTypes: Readonly<Record<string, ArgControl>>;
  readonly args: Readonly<Record<string, unknown>>;
  readonly onArgChange: (key: string, value: unknown) => void;
  readonly onResetArgs: () => void;
  readonly actions: readonly ActionLogEntry[];
  readonly onClearActions: () => void;
  readonly a11yResult: A11yAuditResult | null;
  readonly onRerunA11y: () => void;
}

function formatCheckedAt(isoOrTime: string): string {
  const parsed = new Date(isoOrTime);
  if (Number.isNaN(parsed.getTime())) return isoOrTime;
  return parsed.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function formatArgLabel(key: string, control: ArgControl): string {
  if (control.label && control.label.trim().length > 0) {
    return control.label;
  }
  const spaced = key
    .replaceAll(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replaceAll(/[_-]+/g, " ")
    .trim();
  if (spaced.length === 0) return key;
  return `${spaced.slice(0, 1).toUpperCase()}${spaced.slice(1)}`;
}

function highlightElement(finding: A11yFinding): void {
  let target: HTMLElement | null = finding.element ?? null;
  if (!target || !target.isConnected) {
    try {
      const queried = document.querySelector(finding.selector);
      target = queried instanceof HTMLElement ? queried : null;
    } catch {
      target = null;
    }
  }
  if (!target) return;

  target.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });

  const prevOutline = target.style.outline;
  const prevOutlineOffset = target.style.outlineOffset;
  const prevTransition = target.style.transition;

  target.style.transition = "outline-color 150ms ease";
  target.style.outline =
    finding.severity === "error"
      ? "3px solid oklch(0.62 0.22 25)"
      : "3px solid oklch(0.75 0.16 80)";
  target.style.outlineOffset = "2px";

  window.setTimeout(() => {
    target.style.outline = prevOutline;
    target.style.outlineOffset = prevOutlineOffset;
    target.style.transition = prevTransition;
  }, 1800);
}

interface NumberControlFieldProps {
  readonly inputId: string;
  readonly label: string;
  readonly control: ArgControlNumber;
  readonly value: unknown;
  readonly onChange: (nextVal: number) => void;
}

function NumberControlField({ inputId, label, control, value, onChange }: NumberControlFieldProps) {
  const numericValue = typeof value === "number" && Number.isFinite(value) ? value : 0;
  const [draft, setDraft] = useState<string | null>(null);

  const displayed = draft ?? String(numericValue);

  const commit = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed.length === 0 || trimmed === "-" || trimmed === ".") {
      setDraft(null);
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setDraft(null);
      return;
    }
    let clamped = parsed;
    if (typeof control.min === "number") {
      clamped = Math.max(control.min, clamped);
    }
    if (typeof control.max === "number") {
      clamped = Math.min(control.max, clamped);
    }
    onChange(clamped);
    setDraft(null);
  };

  return (
    <div {...stylex.props(shellStyles.controlRow)}>
      <label htmlFor={inputId} {...stylex.props(shellStyles.controlLabel)}>
        {label}
      </label>
      <input
        id={inputId}
        type="text"
        inputMode="numeric"
        value={displayed}
        onChange={(event) => {
          const nextRaw = event.target.value;
          setDraft(nextRaw);
          const parsed = Number(nextRaw.trim());
          if (nextRaw.trim().length > 0 && Number.isFinite(parsed)) {
            let clamped = parsed;
            if (typeof control.min === "number") clamped = Math.max(control.min, clamped);
            if (typeof control.max === "number") clamped = Math.min(control.max, clamped);
            onChange(clamped);
          }
        }}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            commit(event.currentTarget.value);
          } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            const step = control.step ?? 1;
            const delta = event.key === "ArrowUp" ? step : -step;
            let nextNum = numericValue + delta;
            if (typeof control.min === "number") nextNum = Math.max(control.min, nextNum);
            if (typeof control.max === "number") nextNum = Math.min(control.max, nextNum);
            onChange(nextNum);
            setDraft(null);
          }
        }}
        {...stylex.props(shellStyles.controlInput)}
      />
      {control.description ? (
        <span {...stylex.props(shellStyles.controlDesc)}>{control.description}</span>
      ) : null}
    </div>
  );
}

export function AddonsPanel({
  activeTab,
  onSelectTab,
  onClose,
  argTypes,
  args,
  onArgChange,
  onResetArgs,
  actions,
  onClearActions,
  a11yResult,
  onRerunA11y,
}: AddonsPanelProps) {
  const baseId = useId();
  const argEntries = Object.entries(argTypes);

  const findings = a11yResult?.findings ?? [];
  const errorCount = findings.filter((item) => item.severity === "error").length;
  const warningCount = findings.filter((item) => item.severity === "warning").length;

  let a11yTabPillStyle = shellStyles.pillSuccess;
  let a11yTabPillText = "Pass";
  if (!a11yResult) {
    a11yTabPillStyle = shellStyles.pillNeutral;
    a11yTabPillText = "--";
  } else if (errorCount > 0) {
    a11yTabPillStyle = shellStyles.pillDanger;
    a11yTabPillText = String(errorCount);
  } else if (warningCount > 0) {
    a11yTabPillStyle = shellStyles.pillWarning;
    a11yTabPillText = String(warningCount);
  }

  return (
    <section
      data-storyboard-shell="true"
      aria-label="Story addons"
      {...stylex.props(shellStyles.addonsDrawer)}
    >
      <div {...stylex.props(shellStyles.addonsHeader)}>
        <div role="tablist" aria-label="Addon panels" {...stylex.props(shellStyles.tabList)}>
          <button
            type="button"
            role="tab"
            id={`${baseId}-tab-controls`}
            aria-selected={activeTab === "controls"}
            aria-controls={`${baseId}-panel-controls`}
            onClick={() => onSelectTab("controls")}
            {...stylex.props(
              shellStyles.tabBtn,
              activeTab === "controls" && shellStyles.tabBtnActive,
            )}
          >
            <SlidersHorizontal size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
            <span>Controls</span>
            <span {...stylex.props(shellStyles.pillBadge, shellStyles.pillNeutral)}>
              {argEntries.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            id={`${baseId}-tab-actions`}
            aria-selected={activeTab === "actions"}
            aria-controls={`${baseId}-panel-actions`}
            onClick={() => onSelectTab("actions")}
            {...stylex.props(
              shellStyles.tabBtn,
              activeTab === "actions" && shellStyles.tabBtnActive,
            )}
          >
            <Activity size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
            <span>Actions</span>
            <span {...stylex.props(shellStyles.pillBadge, shellStyles.pillNeutral)}>
              {actions.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            id={`${baseId}-tab-a11y`}
            aria-selected={activeTab === "a11y"}
            aria-controls={`${baseId}-panel-a11y`}
            onClick={() => onSelectTab("a11y")}
            {...stylex.props(shellStyles.tabBtn, activeTab === "a11y" && shellStyles.tabBtnActive)}
          >
            <ShieldCheck size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
            <span>A11y</span>
            <span {...stylex.props(shellStyles.pillBadge, a11yTabPillStyle)}>
              {a11yTabPillText}
            </span>
          </button>
        </div>

        <div {...stylex.props(shellStyles.addonsHeaderActions)}>
          {activeTab === "controls" && argEntries.length > 0 ? (
            <button type="button" onClick={onResetArgs} {...stylex.props(shellStyles.toolBtn)}>
              <RotateCcw size={12} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
              <span>Reset controls</span>
            </button>
          ) : null}

          {activeTab === "actions" && actions.length > 0 ? (
            <button type="button" onClick={onClearActions} {...stylex.props(shellStyles.toolBtn)}>
              <Trash2 size={12} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
              <span>Clear</span>
            </button>
          ) : null}

          {activeTab === "a11y" ? (
            <button type="button" onClick={onRerunA11y} {...stylex.props(shellStyles.toolBtn)}>
              <RefreshCw size={12} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
              <span>Re-run check</span>
            </button>
          ) : null}

          <button
            type="button"
            aria-label="Close addons drawer"
            title="Close addons drawer (C)"
            onClick={onClose}
            {...stylex.props(
              shellStyles.toolBtn,
              shellStyles.toolBtnGhost,
              shellStyles.toolBtnIcon,
            )}
          >
            <X size={14} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
          </button>
        </div>
      </div>

      <div {...stylex.props(shellStyles.addonsBody)}>
        {activeTab === "controls" ? (
          <div
            role="tabpanel"
            id={`${baseId}-panel-controls`}
            aria-labelledby={`${baseId}-tab-controls`}
          >
            {argEntries.length === 0 ? (
              <div {...stylex.props(shellStyles.addonEmpty)}>
                This story has no configurable controls.
              </div>
            ) : (
              <div {...stylex.props(shellStyles.controlsGrid)}>
                {argEntries.map(([argKey, control]) => {
                  const fieldId = `${baseId}-arg-${argKey}`;
                  const label = formatArgLabel(argKey, control);
                  const currentValue = args[argKey];

                  if (control.control === "boolean") {
                    const checked = Boolean(currentValue);
                    return (
                      <div key={argKey} {...stylex.props(shellStyles.controlRow)}>
                        <div {...stylex.props(shellStyles.switchRow)}>
                          <label htmlFor={fieldId} {...stylex.props(shellStyles.controlLabel)}>
                            {label}
                          </label>
                          <button
                            id={fieldId}
                            type="button"
                            role="switch"
                            aria-checked={checked}
                            onClick={() => onArgChange(argKey, !checked)}
                            {...stylex.props(
                              shellStyles.switchTrack,
                              checked && shellStyles.switchTrackOn,
                            )}
                          >
                            <span
                              aria-hidden="true"
                              {...stylex.props(
                                shellStyles.switchThumb,
                                checked && shellStyles.switchThumbOn,
                              )}
                            />
                          </button>
                        </div>
                        {control.description ? (
                          <span {...stylex.props(shellStyles.controlDesc)}>
                            {control.description}
                          </span>
                        ) : null}
                      </div>
                    );
                  }

                  if (control.control === "radio") {
                    const selected = typeof currentValue === "string" ? currentValue : "";
                    const groupLabelId = `${fieldId}-label`;
                    return (
                      <div key={argKey} {...stylex.props(shellStyles.controlRow)}>
                        <span id={groupLabelId} {...stylex.props(shellStyles.controlLabel)}>
                          {label}
                        </span>
                        <div
                          role="radiogroup"
                          aria-labelledby={groupLabelId}
                          {...stylex.props(shellStyles.radioGroup)}
                        >
                          {control.options.map((option) => {
                            const isChecked = selected === option;
                            return (
                              <button
                                key={option}
                                type="button"
                                role="radio"
                                aria-checked={isChecked}
                                onClick={() => onArgChange(argKey, option)}
                                {...stylex.props(
                                  shellStyles.radioChip,
                                  isChecked && shellStyles.radioChipActive,
                                )}
                              >
                                {option}
                              </button>
                            );
                          })}
                        </div>
                        {control.description ? (
                          <span {...stylex.props(shellStyles.controlDesc)}>
                            {control.description}
                          </span>
                        ) : null}
                      </div>
                    );
                  }

                  if (control.control === "select") {
                    const selected = typeof currentValue === "string" ? currentValue : "";
                    return (
                      <div key={argKey} {...stylex.props(shellStyles.controlRow)}>
                        <label htmlFor={fieldId} {...stylex.props(shellStyles.controlLabel)}>
                          {label}
                        </label>
                        <select
                          id={fieldId}
                          value={selected}
                          onChange={(event) => onArgChange(argKey, event.target.value)}
                          {...stylex.props(shellStyles.controlSelect)}
                        >
                          {control.options.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                        {control.description ? (
                          <span {...stylex.props(shellStyles.controlDesc)}>
                            {control.description}
                          </span>
                        ) : null}
                      </div>
                    );
                  }

                  if (control.control === "number") {
                    return (
                      <NumberControlField
                        key={argKey}
                        inputId={fieldId}
                        label={label}
                        control={control}
                        value={currentValue}
                        onChange={(nextNum) => onArgChange(argKey, nextNum)}
                      />
                    );
                  }

                  if (control.control !== "text") {
                    return null;
                  }

                  const textVal = typeof currentValue === "string" ? currentValue : "";
                  return (
                    <div key={argKey} {...stylex.props(shellStyles.controlRow)}>
                      <label htmlFor={fieldId} {...stylex.props(shellStyles.controlLabel)}>
                        {label}
                      </label>
                      <input
                        id={fieldId}
                        type="text"
                        value={textVal}
                        placeholder={control.placeholder}
                        onChange={(event) => onArgChange(argKey, event.target.value)}
                        {...stylex.props(shellStyles.controlInput)}
                      />
                      {control.description ? (
                        <span {...stylex.props(shellStyles.controlDesc)}>
                          {control.description}
                        </span>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}

        {activeTab === "actions" ? (
          <div
            role="tabpanel"
            id={`${baseId}-panel-actions`}
            aria-labelledby={`${baseId}-tab-actions`}
          >
            {actions.length === 0 ? (
              <div {...stylex.props(shellStyles.addonEmpty)}>
                No actions logged yet. Interact with the story to inspect callbacks.
              </div>
            ) : (
              <div {...stylex.props(shellStyles.actionsList)}>
                {actions.map((entry) => (
                  <div key={entry.id} {...stylex.props(shellStyles.actionRow)}>
                    <span {...stylex.props(shellStyles.actionTime)}>{entry.timestamp}</span>
                    <span {...stylex.props(shellStyles.actionName)}>{entry.name}</span>
                    <span {...stylex.props(shellStyles.actionPayload)}>{entry.payload}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {activeTab === "a11y" ? (
          <div role="tabpanel" id={`${baseId}-panel-a11y`} aria-labelledby={`${baseId}-tab-a11y`}>
            {!a11yResult ? (
              <div {...stylex.props(shellStyles.addonEmpty)}>Running accessibility check...</div>
            ) : (
              <>
                <div {...stylex.props(shellStyles.a11ySummaryBar)}>
                  {errorCount === 0 ? (
                    <span {...stylex.props(shellStyles.pillBadge, shellStyles.pillSuccess)}>
                      <CheckCircle2
                        size={11}
                        aria-hidden="true"
                        {...stylex.props(shellStyles.icon)}
                      />
                      <span>Pass</span>
                    </span>
                  ) : (
                    <span {...stylex.props(shellStyles.pillBadge, shellStyles.pillDanger)}>
                      <AlertCircle
                        size={11}
                        aria-hidden="true"
                        {...stylex.props(shellStyles.icon)}
                      />
                      <span>
                        {errorCount} {errorCount === 1 ? "error" : "errors"}
                      </span>
                    </span>
                  )}

                  {warningCount > 0 ? (
                    <span {...stylex.props(shellStyles.pillBadge, shellStyles.pillWarning)}>
                      <AlertTriangle
                        size={11}
                        aria-hidden="true"
                        {...stylex.props(shellStyles.icon)}
                      />
                      <span>
                        {warningCount} {warningCount === 1 ? "warning" : "warnings"}
                      </span>
                    </span>
                  ) : null}

                  <span {...stylex.props(shellStyles.a11yMetaStat)}>
                    <span>Focusable elements:</span>
                    <strong>{a11yResult.focusableCount}</strong>
                  </span>

                  <span {...stylex.props(shellStyles.a11yMetaStat)}>
                    <span>Checked at</span>
                    <span>{formatCheckedAt(a11yResult.checkedAt)}</span>
                  </span>
                </div>

                {findings.length === 0 ? (
                  <div {...stylex.props(shellStyles.addonEmpty)}>
                    Zero accessibility issues detected in this story.
                  </div>
                ) : (
                  <div {...stylex.props(shellStyles.a11yList)}>
                    {findings.map((finding) => {
                      const isError = finding.severity === "error";
                      return (
                        <button
                          key={finding.id}
                          type="button"
                          onClick={() => highlightElement(finding)}
                          {...stylex.props(shellStyles.a11yFindingBtn)}
                        >
                          <div {...stylex.props(shellStyles.a11yFindingMain)}>
                            <div {...stylex.props(shellStyles.a11yFindingHead)}>
                              <span
                                {...stylex.props(
                                  shellStyles.pillBadge,
                                  isError ? shellStyles.pillDanger : shellStyles.pillWarning,
                                )}
                              >
                                {finding.severity}
                              </span>
                              <span {...stylex.props(shellStyles.a11yRule)}>{finding.rule}</span>
                            </div>
                            <span {...stylex.props(shellStyles.a11yMessage)}>
                              {finding.message}
                            </span>
                            <span {...stylex.props(shellStyles.a11ySelector)}>
                              {finding.selector}
                            </span>
                          </div>
                          <Crosshair
                            size={14}
                            aria-hidden="true"
                            {...stylex.props(shellStyles.icon)}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
