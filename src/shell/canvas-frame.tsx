import * as stylex from "@stylexjs/stylex";
import { AlertTriangle, Minimize2, RotateCcw } from "lucide-react";
import {
  Component,
  type ErrorInfo,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useRef,
  useState,
} from "react";
import type { StoryLayoutMode, StoryViewportId } from "../types";
import { shellStyles } from "./styles";

const MIN_CANVAS_WIDTH = 320;
const MAX_CANVAS_WIDTH = 2400;

export function getPresetWidthPx(viewport: StoryViewportId): number | null {
  if (viewport === "desktop") return 1280;
  if (viewport === "tablet") return 820;
  if (viewport === "mobile") return 390;
  return null;
}

interface ErrorBoundaryProps {
  readonly resetKey: string;
  readonly children: ReactNode;
}

interface ErrorBoundaryState {
  readonly error: Error | null;
  readonly lastResetKey: string;
}

class StoryErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error };
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState,
  ): Partial<ErrorBoundaryState> | null {
    if (props.resetKey !== state.lastResetKey) {
      return { error: null, lastResetKey: props.resetKey };
    }
    return null;
  }

  override state: ErrorBoundaryState = {
    error: null,
    lastResetKey: this.props.resetKey,
  };

  override componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error is rendered in the fallback card; no console noise.
  }

  handleRetry = () => {
    this.setState({ error: null });
  };

  override render() {
    if (this.state.error) {
      return (
        <div {...stylex.props(shellStyles.stateCardWrap)}>
          <div role="alert" {...stylex.props(shellStyles.errorCard)}>
            <div {...stylex.props(shellStyles.errorTitle)}>
              <AlertTriangle size={15} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
              <span>Story failed to render</span>
            </div>
            <pre {...stylex.props(shellStyles.errorMessage)}>
              {this.state.error.message || String(this.state.error)}
            </pre>
            <div>
              <button
                type="button"
                onClick={this.handleRetry}
                {...stylex.props(shellStyles.toolBtn)}
              >
                <RotateCcw size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
                <span>Retry render</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export interface CanvasFrameProps {
  readonly viewport: StoryViewportId;
  readonly customWidth: number | null;
  readonly measuredWidth: number;
  readonly layout: StoryLayoutMode;
  readonly isPreview: boolean;
  readonly storyResetKey: string;
  readonly canvasRef: RefObject<HTMLDivElement | null>;
  readonly onCustomWidthChange: (nextWidth: number | null) => void;
  readonly onResizingChange: (isResizing: boolean) => void;
  readonly onExitPreview: () => void;
  readonly children: ReactNode;
}

function getCanvasLayoutStyle(layout: StoryLayoutMode) {
  if (layout === "fullscreen") return shellStyles.canvasFullscreen;
  if (layout === "centered") return shellStyles.canvasCentered;
  return shellStyles.canvasPadded;
}

export function CanvasFrame({
  viewport,
  customWidth,
  measuredWidth,
  layout,
  isPreview,
  storyResetKey,
  canvasRef,
  onCustomWidthChange,
  onResizingChange,
  onExitPreview,
  children,
}: CanvasFrameProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const presetWidth = getPresetWidthPx(viewport);
  const targetWidth = customWidth ?? presetWidth;
  const isFramed = targetWidth !== null;
  const isChromelessFull = isPreview && !isFramed;

  const clampWidth = (rawWidth: number): number => {
    const stageEl = stageRef.current;
    const maxAllowed = stageEl
      ? Math.max(MIN_CANVAS_WIDTH, Math.min(MAX_CANVAS_WIDTH, Math.floor(stageEl.clientWidth - 48)))
      : MAX_CANVAS_WIDTH;
    return Math.max(MIN_CANVAS_WIDTH, Math.min(maxAllowed, Math.round(rawWidth)));
  };

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    onResizingChange(true);
  };

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (!dragging) return;
    const stageEl = stageRef.current;
    if (!stageEl) return;
    const stageRect = stageEl.getBoundingClientRect();
    const stageCenterX = stageRect.left + stageRect.width / 2;
    const widthFromCenter = (event.clientX - stageCenterX) * 2;
    onCustomWidthChange(clampWidth(widthFromCenter));
  };

  const endDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (!dragging) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDragging(false);
    onResizingChange(false);
  };

  const handleResizeKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = event.shiftKey ? 64 : 16;
    const current = customWidth ?? presetWidth ?? Math.round(measuredWidth || 1024);

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      onCustomWidthChange(clampWidth(current - step));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      onCustomWidthChange(clampWidth(current + step));
    } else if (event.key === "Enter" || event.key === "Backspace") {
      event.preventDefault();
      onCustomWidthChange(null);
    }
  };

  const currentAriaWidth = Math.round(targetWidth ?? measuredWidth);

  return (
    <main
      ref={stageRef}
      aria-label="Story canvas"
      {...stylex.props(shellStyles.stageBackdrop, isChromelessFull && shellStyles.stagePreviewFull)}
    >
      <div
        {...stylex.props(
          isFramed ? shellStyles.stageInnerCentered : shellStyles.stageInnerResponsive,
        )}
      >
        <div
          {...stylex.props(shellStyles.frameShell, !isFramed && shellStyles.frameShellResponsive)}
          style={targetWidth !== null ? { width: `${targetWidth}px` } : undefined}
        >
          <div {...stylex.props(shellStyles.frameBox, isFramed && shellStyles.frameBoxFramed)}>
            <div
              ref={canvasRef}
              data-storyboard-canvas="true"
              {...stylex.props(getCanvasLayoutStyle(layout))}
            >
              <StoryErrorBoundary resetKey={storyResetKey}>{children}</StoryErrorBoundary>
            </div>
          </div>

          {!isPreview ? (
            <button
              type="button"
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize canvas width. Double-click or press Enter to reset."
              aria-valuemin={MIN_CANVAS_WIDTH}
              aria-valuemax={MAX_CANVAS_WIDTH}
              aria-valuenow={currentAriaWidth}
              title="Drag to resize canvas width (double-click to reset)"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onDoubleClick={() => onCustomWidthChange(null)}
              onKeyDown={handleResizeKeyDown}
              {...stylex.props(
                shellStyles.resizeHandle,
                !isFramed && shellStyles.resizeHandleResponsive,
              )}
            >
              <span
                aria-hidden="true"
                {...stylex.props(shellStyles.resizeGrip, dragging && shellStyles.resizeGripActive)}
              />
            </button>
          ) : null}
        </div>
      </div>

      {isPreview ? (
        <button
          type="button"
          aria-label="Exit fullscreen preview"
          title="Exit fullscreen preview (F)"
          onClick={onExitPreview}
          {...stylex.props(shellStyles.floatingExitBtn)}
        >
          <Minimize2 size={13} aria-hidden="true" {...stylex.props(shellStyles.icon)} />
          <span>Exit preview</span>
        </button>
      ) : null}
    </main>
  );
}
