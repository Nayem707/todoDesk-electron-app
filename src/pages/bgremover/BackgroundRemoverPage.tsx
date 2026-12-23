import { useMemo, useState, type DragEvent, type ReactNode } from "react";
import {
  Download,
  Eraser,
  ImagePlus,
  Loader2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AnalysisErrorCard } from "../../components/ui/AnalysisErrorCard";
import { AnalysisProgress } from "../../components/ui/AnalysisProgress";
import { EmptyState } from "../../components/ui/EmptyState";
import { Tabs } from "../../components/ui/Tabs";
import { useBackgroundRemover } from "./hooks/useBackgroundRemover";
import type { BgRemoveBackground, BgRemoveFormat, BgRemovePreviewMode } from "./types/bgRemove";
import { cn } from "../../utils/cn";

const PROCESS_STEPS = [
  { id: "downloading", label: "Downloading model" },
  { id: "reading", label: "Reading image" },
  { id: "preparing", label: "Preparing" },
  { id: "segmenting", label: "Removing background" },
  { id: "compositing", label: "Applying mask" },
  { id: "done", label: "Done" },
];

const BG_OPTIONS: { id: BgRemoveBackground; label: string }[] = [
  { id: "transparent", label: "Transparent" },
  { id: "white", label: "White" },
  { id: "black", label: "Black" },
  { id: "color", label: "Custom color" },
  { id: "image", label: "Image" },
];

const PREVIEW_TABS: { id: BgRemovePreviewMode; label: string }[] = [
  { id: "original", label: "Original" },
  { id: "result", label: "Result" },
  { id: "sideBySide", label: "Side by side" },
  { id: "slider", label: "Compare" },
];

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function BackgroundRemoverPage() {
  const {
    model,
    source,
    queue,
    result,
    composedPreview,
    background,
    setBackground,
    color,
    setColor,
    bgImage,
    bgFit,
    setBgFit,
    previewMode,
    setPreviewMode,
    format,
    setFormat,
    quality,
    setQuality,
    running,
    downloading,
    downloadPercent,
    step,
    error,
    zoom,
    setZoom,
    selectImages,
    importFile,
    processCurrent,
    cancel,
    reset,
    pickBgImage,
    exportCurrent,
    processNextInQueue,
  } = useBackgroundRemover();

  const [dragOver, setDragOver] = useState(false);
  const [slider, setSlider] = useState(50);

  const resultSrc = composedPreview || result?.cutout.previewDataUrl || null;
  const busy = running || downloading;

  const metaLine = useMemo(() => {
    if (!source) return null;
    return `${source.width}×${source.height} · ${formatBytes(source.bytes)} · ${source.format}`;
  }, [source]);

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void importFile(file);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Background Remover</h1>
          <p className="mt-1 text-sm text-[rgb(var(--muted))]">
            Remove backgrounds locally with U²-Net. Images stay on your computer.
          </p>
        </div>
        {model && (
          <p className="text-xs text-[rgb(var(--muted))]">
            Model: {model.id} ({model.ready ? "ready" : "not downloaded"}) · {model.license}
          </p>
        )}
      </div>

      {!model?.ready && !busy && (
        <section className="rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-4 text-sm">
          <p className="font-medium">One-time model download (~4.4 MB)</p>
          <p className="mt-1 text-[rgb(var(--muted))]">
            Apache-2.0 U²-Net portable weights. Downloaded on first use with progress, then cached.
          </p>
        </section>
      )}

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        className={cn(
          "rounded-2xl border border-dashed p-6 transition-colors",
          dragOver
            ? "border-[rgb(var(--accent))] bg-[rgb(var(--accent))]/5"
            : "border-[rgb(var(--border))] bg-[rgb(var(--surface))]"
        )}
      >
        {source ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-medium">{source.fileName}</p>
              {metaLine && <p className="mt-1 text-sm text-[rgb(var(--muted))]">{metaLine}</p>}
              {queue.length > 0 && (
                <p className="mt-1 text-xs text-[rgb(var(--muted))]">
                  {queue.length} more in queue
                  <button
                    type="button"
                    className="ml-2 underline"
                    onClick={() => void processNextInQueue()}
                  >
                    Next
                  </button>
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void selectImages()}
                className="rounded-lg border border-[rgb(var(--border))] px-3 py-2 text-sm"
              >
                Replace
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void processCurrent()}
                className="inline-flex items-center gap-2 rounded-lg bg-[rgb(var(--accent))] px-3 py-2 text-sm font-medium text-[rgb(var(--accent-foreground))] disabled:opacity-50"
              >
                {busy ? <Loader2 size={15} className="animate-spin" /> : <Eraser size={15} />}
                Remove background
              </button>
              {busy && (
                <button
                  type="button"
                  onClick={() => void cancel()}
                  className="rounded-lg border border-[rgb(var(--border))] px-3 py-2 text-sm"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        ) : (
          <EmptyState
            title="Add an image"
            description="Drop a JPG, PNG, or WebP here, or choose files. Max 25 MB."
            action={
              <button
                type="button"
                onClick={() => void selectImages()}
                className="inline-flex items-center gap-2 rounded-lg bg-[rgb(var(--accent))] px-3 py-2 text-sm font-medium text-[rgb(var(--accent-foreground))]"
              >
                <ImagePlus size={15} />
                Choose image
              </button>
            }
          />
        )}
      </div>

      {(running || downloading) && (
        <AnalysisProgress
          step={step || (downloading ? "downloading" : "segmenting")}
          steps={PROCESS_STEPS}
          title={
            downloading
              ? `Downloading model… ${downloadPercent}%`
              : "Removing background…"
          }
        />
      )}

      {error && (
        <AnalysisErrorCard
          error={error}
          fallbackTitle="Background removal failed"
          titleOverrides={{
            CANCELLED: "Cancelled",
            BUSY: "Busy",
            UNSUPPORTED_TYPE: "Unsupported file",
            TOO_LARGE: "File too large",
            INVALID_IMAGE: "Invalid image",
            MODEL_CORRUPT: "Model check failed",
            DOWNLOAD_FAILED: "Download failed",
            INVALID_EXPORT: "Export blocked",
          }}
        />
      )}

      {source && (
        <section className="space-y-4 rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs
              items={PREVIEW_TABS}
              value={previewMode}
              onChange={setPreviewMode}
              ariaLabel="Preview mode"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                className="rounded-lg border border-[rgb(var(--border))] p-2"
              >
                <ZoomOut size={15} />
              </button>
              <button
                type="button"
                aria-label="Fit"
                onClick={() => setZoom(1)}
                className="rounded-lg border border-[rgb(var(--border))] px-2 py-1 text-xs"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                className="rounded-lg border border-[rgb(var(--border))] p-2"
              >
                <ZoomIn size={15} />
              </button>
              {result && (
                <button
                  type="button"
                  onClick={reset}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[rgb(var(--border))] px-2 py-1.5 text-xs"
                >
                  <RotateCcw size={13} />
                  Reset
                </button>
              )}
            </div>
          </div>

          <PreviewCanvas
            mode={previewMode}
            original={source.previewDataUrl}
            result={resultSrc}
            zoom={zoom}
            slider={slider}
            onSlider={setSlider}
          />
        </section>
      )}

      {result && (
        <section className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-5">
            <h2 className="text-sm font-semibold">Background</h2>
            <div className="flex flex-wrap gap-2">
              {BG_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => {
                    if (option.id === "image") {
                      void pickBgImage();
                      return;
                    }
                    setBackground(option.id);
                  }}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-sm",
                    background === option.id
                      ? "border-[rgb(var(--accent))] bg-[rgb(var(--accent))]/10"
                      : "border-[rgb(var(--border))]"
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {background === "color" && (
              <label className="flex items-center gap-3 text-sm">
                Color
                <input
                  type="color"
                  value={color}
                  onChange={(event) => setColor(event.target.value)}
                  className="h-9 w-14 cursor-pointer rounded border border-[rgb(var(--border))] bg-transparent"
                />
                <span className="text-[rgb(var(--muted))]">{color}</span>
              </label>
            )}
            {background === "image" && (
              <div className="space-y-2 text-sm">
                <p className="text-[rgb(var(--muted))]">
                  {bgImage ? bgImage.fileName : "No background image selected"}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void pickBgImage()}
                    className="rounded-lg border border-[rgb(var(--border))] px-3 py-1.5"
                  >
                    Choose image
                  </button>
                  <select
                    value={bgFit}
                    onChange={(event) => setBgFit(event.target.value as typeof bgFit)}
                    className="rounded-lg border border-[rgb(var(--border))] bg-transparent px-2 py-1.5"
                  >
                    <option value="cover">Cover</option>
                    <option value="contain">Contain</option>
                    <option value="fill">Fill</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-2xl border border-[rgb(var(--border))] bg-[rgb(var(--surface))] p-5">
            <h2 className="text-sm font-semibold">Export</h2>
            <div className="flex flex-wrap gap-2">
              {(["png", "jpg", "webp"] as BgRemoveFormat[]).map((item) => (
                <button
                  key={item}
                  type="button"
                  disabled={item === "jpg" && background === "transparent"}
                  title={
                    item === "jpg" && background === "transparent"
                      ? "JPG cannot keep transparency"
                      : undefined
                  }
                  onClick={() => setFormat(item)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-sm uppercase disabled:opacity-40",
                    format === item
                      ? "border-[rgb(var(--accent))] bg-[rgb(var(--accent))]/10"
                      : "border-[rgb(var(--border))]"
                  )}
                >
                  {item}
                </button>
              ))}
            </div>
            {(format === "jpg" || format === "webp") && (
              <label className="block text-sm">
                Quality: {quality}
                <input
                  type="range"
                  min={40}
                  max={100}
                  value={quality}
                  onChange={(event) => setQuality(Number(event.target.value))}
                  className="mt-2 w-full"
                />
              </label>
            )}
            <button
              type="button"
              onClick={() => void exportCurrent()}
              className="inline-flex items-center gap-2 rounded-lg bg-[rgb(var(--accent))] px-3 py-2 text-sm font-medium text-[rgb(var(--accent-foreground))]"
            >
              <Download size={15} />
              Save as…
            </button>
            <p className="text-xs text-[rgb(var(--muted))]">
              Original file is never overwritten. Transparent exports stay PNG/WebP only.
            </p>
          </div>
        </section>
      )}
    </div>
  );
}

function PreviewCanvas({
  mode,
  original,
  result,
  zoom,
  slider,
  onSlider,
}: {
  mode: BgRemovePreviewMode;
  original: string;
  result: string | null;
  zoom: number;
  slider: number;
  onSlider: (value: number) => void;
}) {
  if (mode === "original" || !result) {
    return (
      <div className="todo-scroll max-h-[55vh] overflow-auto rounded-xl bg-black/5 p-3 dark:bg-white/5">
        <img
          src={original}
          alt="Original"
          style={{ transform: `scale(${zoom})`, transformOrigin: "top left" }}
          className="max-w-full rounded-lg"
        />
      </div>
    );
  }

  if (mode === "sideBySide") {
    return (
      <div className="grid gap-3 md:grid-cols-2">
        <CheckerFrame>
          <img
            src={original}
            alt="Original"
            style={{ transform: `scale(${zoom})`, transformOrigin: "top left" }}
            className="max-w-full"
          />
        </CheckerFrame>
        <CheckerFrame>
          <img
            src={result}
            alt="Result"
            style={{ transform: `scale(${zoom})`, transformOrigin: "top left" }}
            className="max-w-full"
          />
        </CheckerFrame>
      </div>
    );
  }

  if (mode === "slider") {
    return (
      <div className="space-y-3">
        <div className="relative overflow-hidden rounded-xl border border-[rgb(var(--border))]">
          <div
            className="relative"
            style={{
              backgroundImage:
                "linear-gradient(45deg, #cfcfcf 25%, transparent 25%), linear-gradient(-45deg, #cfcfcf 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cfcfcf 75%), linear-gradient(-45deg, transparent 75%, #cfcfcf 75%)",
              backgroundSize: "16px 16px",
              backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0",
              backgroundColor: "#efefef",
            }}
          >
            <img src={original} alt="Original" className="block w-full" />
            <img
              src={result}
              alt="Result"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              style={{ clipPath: `inset(0 ${100 - slider}% 0 0)` }}
            />
            <div
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/90 shadow"
              style={{ left: `${slider}%` }}
            />
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={slider}
          onChange={(event) => onSlider(Number(event.target.value))}
          className="w-full"
          aria-label="Before after slider"
        />
      </div>
    );
  }

  return (
    <CheckerFrame>
      <div className="todo-scroll max-h-[55vh] overflow-auto p-3">
        <img
          src={result}
          alt="Result"
          style={{ transform: `scale(${zoom})`, transformOrigin: "top left" }}
          className="max-w-full rounded-lg"
        />
      </div>
    </CheckerFrame>
  );
}

function CheckerFrame({ children }: { children: ReactNode }) {
  return (
    <div
      className="overflow-hidden rounded-xl border border-[rgb(var(--border))]"
      style={{
        backgroundImage:
          "linear-gradient(45deg, #cfcfcf 25%, transparent 25%), linear-gradient(-45deg, #cfcfcf 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cfcfcf 75%), linear-gradient(-45deg, transparent 75%, #cfcfcf 75%)",
        backgroundSize: "16px 16px",
        backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0",
        backgroundColor: "#efefef",
      }}
    >
      {children}
    </div>
  );
}
