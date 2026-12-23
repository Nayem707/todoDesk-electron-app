import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { patchAppSession } from "../../../session/sessionClient";
import { bgRemoveService } from "../services/bgRemoveService";
import type {
  BgRemoveBackground,
  BgRemoveFit,
  BgRemoveFormat,
  BgRemoveImageInfo,
  BgRemoveModelStatus,
  BgRemovePreviewMode,
  BgRemoveProcessResult,
  BgRemoveProcessStep,
} from "../types/bgRemove";
import { getErrorMessage } from "../../../utils/errors";

const sessionUi = {
  background: "transparent" as BgRemoveBackground,
  color: "#ffffff",
  previewMode: "result" as BgRemovePreviewMode,
};

export function restoreBgRemoveSession(input?: {
  background?: string;
  color?: string;
  previewMode?: string;
} | null) {
  if (
    input?.background === "transparent" ||
    input?.background === "white" ||
    input?.background === "black" ||
    input?.background === "color" ||
    input?.background === "image"
  ) {
    sessionUi.background = input.background;
  }
  if (typeof input?.color === "string" && /^#[0-9a-fA-F]{6}$/.test(input.color)) {
    sessionUi.color = input.color;
  }
  if (
    input?.previewMode === "original" ||
    input?.previewMode === "result" ||
    input?.previewMode === "sideBySide" ||
    input?.previewMode === "slider"
  ) {
    sessionUi.previewMode = input.previewMode;
  }
}

function persistUi() {
  patchAppSession({
    bgRemove: {
      background: sessionUi.background,
      color: sessionUi.color,
      previewMode: sessionUi.previewMode,
    },
  });
}

function newRequestId() {
  return crypto.randomUUID();
}

export function useBackgroundRemover() {
  const [model, setModel] = useState<BgRemoveModelStatus | null>(null);
  const [source, setSource] = useState<BgRemoveImageInfo | null>(null);
  const [queue, setQueue] = useState<BgRemoveImageInfo[]>([]);
  const [result, setResult] = useState<BgRemoveProcessResult | null>(null);
  const [composedPreview, setComposedPreview] = useState<string | null>(null);
  const [background, setBackgroundState] = useState<BgRemoveBackground>(sessionUi.background);
  const [color, setColorState] = useState(sessionUi.color);
  const [bgImage, setBgImage] = useState<BgRemoveImageInfo | null>(null);
  const [bgFit, setBgFit] = useState<BgRemoveFit>("cover");
  const [previewMode, setPreviewModeState] = useState<BgRemovePreviewMode>(sessionUi.previewMode);
  const [format, setFormat] = useState<BgRemoveFormat>("png");
  const [quality, setQuality] = useState(92);
  const [running, setRunning] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadPercent, setDownloadPercent] = useState(0);
  const [step, setStep] = useState<BgRemoveProcessStep | null>(null);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [zoom, setZoom] = useState(1);
  const requestIdRef = useRef<string | null>(null);
  const composeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setBackground = (next: BgRemoveBackground) => {
    sessionUi.background = next;
    setBackgroundState(next);
    persistUi();
    if (next !== "transparent" && format === "png") {
      /* keep png */
    }
    if (next === "transparent" && format === "jpg") {
      setFormat("png");
    }
  };

  const setColor = (next: string) => {
    sessionUi.color = next;
    setColorState(next);
    persistUi();
  };

  const setPreviewMode = (next: BgRemovePreviewMode) => {
    sessionUi.previewMode = next;
    setPreviewModeState(next);
    persistUi();
  };

  const refreshStatus = useCallback(async () => {
    try {
      const status = await bgRemoveService.getStatus();
      setModel(status.model);
      setDownloading(status.model.downloading);
    } catch (loadError) {
      console.error("[bgRemove] status failed", loadError);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
    const offProgress = bgRemoveService.onProgress((event) => {
      if (requestIdRef.current && event.requestId && event.requestId !== requestIdRef.current) {
        return;
      }
      if (typeof event.step === "string") {
        setStep(event.step as BgRemoveProcessStep);
      }
    });
    const offModel = bgRemoveService.onModelProgress((event) => {
      if (typeof event.percent === "number") {
        setDownloadPercent(event.percent);
      }
      if (event.phase === "ready") {
        setDownloading(false);
        setDownloadPercent(100);
        void refreshStatus();
      }
      if (event.phase === "downloading") {
        setDownloading(true);
      }
    });
    return () => {
      offProgress();
      offModel();
      if (composeTimer.current) {
        clearTimeout(composeTimer.current);
      }
    };
  }, [refreshStatus]);

  const refreshComposePreview = useCallback(async () => {
    if (!result?.cutout.path) {
      setComposedPreview(null);
      return;
    }
    if (background === "transparent") {
      setComposedPreview(result.cutout.previewDataUrl);
      return;
    }
    try {
      const preview = await bgRemoveService.previewCompose({
        cutoutPath: result.cutout.path,
        background,
        color,
        backgroundImagePath: bgImage?.path ?? null,
        bgFit,
      });
      setComposedPreview(preview.previewDataUrl);
    } catch (previewError) {
      console.error("[bgRemove] preview failed", previewError);
    }
  }, [background, bgFit, bgImage?.path, color, result?.cutout.path, result?.cutout.previewDataUrl]);

  useEffect(() => {
    if (composeTimer.current) {
      clearTimeout(composeTimer.current);
    }
    composeTimer.current = setTimeout(() => {
      void refreshComposePreview();
    }, 120);
  }, [refreshComposePreview]);

  const selectImages = async () => {
    try {
      const picked = await bgRemoveService.pickImages();
      if (picked.cancelled) {
        return;
      }
      const ok = picked.images.filter((item) => !item.error && item.path);
      const failed = picked.images.filter((item) => item.error);
      if (failed.length) {
        toast.error(failed[0]?.error || "Some images could not be opened.");
      }
      if (!ok.length) {
        return;
      }
      setQueue(ok.slice(1));
      setSource(ok[0] ?? null);
      setResult(null);
      setComposedPreview(null);
      setError(null);
      setZoom(1);
    } catch (pickError) {
      toast.error(getErrorMessage(pickError, "Could not open images."));
    }
  };

  const importFile = async (file: File) => {
    const mime = file.type === "image/jpg" ? "image/jpeg" : file.type;
    if (!["image/jpeg", "image/png", "image/webp"].includes(mime)) {
      toast.error("Use JPG, PNG, or WebP.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      toast.error("Image must be under 25 MB.");
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
      const image = await bgRemoveService.importDropped({
        name: file.name,
        mimeType: mime,
        data: base64 || "",
      });
      setQueue([]);
      setSource(image);
      setResult(null);
      setComposedPreview(null);
      setError(null);
      setZoom(1);
    } catch (importError) {
      toast.error(getErrorMessage(importError, "Could not import image."));
    }
  };

  const ensureModelReady = async () => {
    if (model?.ready) {
      return true;
    }
    setDownloading(true);
    setDownloadPercent(0);
    setStep("downloading");
    try {
      const next = await bgRemoveService.downloadModel();
      setModel(next);
      setDownloading(false);
      return next.ready;
    } catch (downloadError) {
      setDownloading(false);
      setError({
        code: "MODEL",
        message: getErrorMessage(downloadError, "Could not download the segmentation model."),
      });
      toast.error(getErrorMessage(downloadError, "Could not download the model."));
      return false;
    }
  };

  const processCurrent = async () => {
    if (!source?.path) {
      toast.message("Choose an image first.");
      return;
    }
    if (running) {
      return;
    }
    const ready = await ensureModelReady();
    if (!ready) {
      return;
    }
    const requestId = newRequestId();
    requestIdRef.current = requestId;
    setRunning(true);
    setError(null);
    setStep("starting");
    try {
      const response = await bgRemoveService.process(source.path, requestId);
      if (response.error) {
        setError(response.error);
        if (response.error.code !== "CANCELLED") {
          toast.error(response.error.message);
        }
        setResult(null);
        return;
      }
      setResult(response.result);
      setPreviewMode("result");
      toast.success("Background removed");
    } catch (processError) {
      const message = getErrorMessage(processError, "Background removal failed.");
      setError({ code: "FAILED", message });
      toast.error(message);
    } finally {
      setRunning(false);
      setStep(null);
      if (requestIdRef.current === requestId) {
        requestIdRef.current = null;
      }
    }
  };

  const cancel = async () => {
    try {
      await bgRemoveService.cancel(requestIdRef.current);
      if (downloading) {
        await bgRemoveService.cancelDownload();
        setDownloading(false);
      }
    } catch {
      /* ignore */
    }
  };

  const reset = () => {
    setResult(null);
    setComposedPreview(null);
    setError(null);
    setZoom(1);
    setBackground("transparent");
  };

  const pickBgImage = async () => {
    try {
      const picked = await bgRemoveService.pickBackgroundImage();
      if (picked.cancelled || !picked.image) {
        return;
      }
      setBgImage(picked.image);
      setBackground("image");
    } catch (pickError) {
      toast.error(getErrorMessage(pickError, "Could not open background image."));
    }
  };

  const exportCurrent = async () => {
    if (!result?.cutout.path) {
      toast.message("Remove the background first.");
      return;
    }
    if (format === "jpg" && background === "transparent") {
      toast.error("JPG needs a solid or image background. Switch background or use PNG.");
      return;
    }
    try {
      const base = result.source.fileName.replace(/\.[^.]+$/, "");
      const saved = await bgRemoveService.exportImage({
        cutoutPath: result.cutout.path,
        background,
        color,
        backgroundImagePath: bgImage?.path ?? null,
        bgFit,
        format,
        quality,
        defaultName: `${base}-no-bg.${format === "jpg" ? "jpg" : format}`,
      });
      if (!saved.cancelled && saved.path) {
        toast.success("Image exported");
      }
    } catch (exportError) {
      toast.error(getErrorMessage(exportError, "Export failed."));
    }
  };

  const processNextInQueue = async () => {
    const next = queue[0];
    if (!next) {
      return;
    }
    setQueue((prev) => prev.slice(1));
    setSource(next);
    setResult(null);
    setComposedPreview(null);
    setError(null);
  };

  return {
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
    refreshStatus,
  };
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}
