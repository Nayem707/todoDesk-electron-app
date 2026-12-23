export type BgRemoveBackground = "transparent" | "white" | "black" | "color" | "image";
export type BgRemoveFormat = "png" | "jpg" | "webp";
export type BgRemovePreviewMode = "original" | "result" | "sideBySide" | "slider";
export type BgRemoveFit = "cover" | "contain" | "fill";

export type BgRemoveProcessStep =
  | "starting"
  | "checking"
  | "loading"
  | "downloading"
  | "reading"
  | "preparing"
  | "segmenting"
  | "compositing"
  | "done";

export interface BgRemoveImageInfo {
  path: string;
  fileName: string;
  width: number;
  height: number;
  bytes: number;
  format: string;
  previewDataUrl: string;
  error?: string;
}

export interface BgRemoveModelStatus {
  id: string;
  ready: boolean;
  path: string;
  bytes: number;
  license: string;
  attribution: string;
  downloading: boolean;
}

export interface BgRemoveStatus {
  model: BgRemoveModelStatus;
  busy: boolean;
  maxBytes: number;
  allowedExtensions: string[];
}

export interface BgRemoveProcessResult {
  id: string;
  source: BgRemoveImageInfo;
  cutout: BgRemoveImageInfo;
  modelId: string;
}

export interface BgRemoveProcessResponse {
  result: BgRemoveProcessResult | null;
  error: { code: string; message: string } | null;
}

export interface BgRemoveProgressEvent {
  requestId?: string;
  phase?: string;
  step?: string;
  percent?: number;
  received?: number;
  total?: number;
}

export interface BgRemoveComposeInput {
  cutoutPath: string;
  background: BgRemoveBackground;
  color?: string;
  backgroundImagePath?: string | null;
  bgFit?: BgRemoveFit;
  format?: BgRemoveFormat;
  quality?: number;
  defaultName?: string;
}

export interface BgRemoveAPI {
  getStatus: () => Promise<import("../../../types/app").IpcResult<BgRemoveStatus>>;
  downloadModel: () => Promise<import("../../../types/app").IpcResult<BgRemoveModelStatus>>;
  cancelDownload: () => Promise<import("../../../types/app").IpcResult<{ cancelled: boolean }>>;
  pickImages: () => Promise<
    import("../../../types/app").IpcResult<{ cancelled: boolean; images: BgRemoveImageInfo[] }>
  >;
  pickBackgroundImage: () => Promise<
    import("../../../types/app").IpcResult<{
      cancelled: boolean;
      image: BgRemoveImageInfo | null;
    }>
  >;
  importDropped: (input: {
    name?: string;
    mimeType: string;
    data: string;
  }) => Promise<import("../../../types/app").IpcResult<BgRemoveImageInfo>>;
  loadImage: (filePath: string) => Promise<import("../../../types/app").IpcResult<BgRemoveImageInfo>>;
  process: (
    sourcePath: string,
    requestId: string
  ) => Promise<import("../../../types/app").IpcResult<BgRemoveProcessResponse>>;
  cancel: (requestId: string | null) => Promise<import("../../../types/app").IpcResult<{ cancelled: boolean }>>;
  previewCompose: (
    input: BgRemoveComposeInput
  ) => Promise<import("../../../types/app").IpcResult<{ previewDataUrl: string }>>;
  exportImage: (
    input: BgRemoveComposeInput & { format: BgRemoveFormat }
  ) => Promise<import("../../../types/app").IpcResult<{ cancelled: boolean; path: string | null }>>;
  onProgress: (callback: (event: BgRemoveProgressEvent) => void) => () => void;
  onModelProgress: (callback: (event: BgRemoveProgressEvent) => void) => () => void;
}
