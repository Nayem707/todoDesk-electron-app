import type {
  BgRemoveComposeInput,
  BgRemoveFormat,
  BgRemoveImageInfo,
  BgRemoveModelStatus,
  BgRemoveProcessResponse,
  BgRemoveProgressEvent,
  BgRemoveStatus,
} from "../types/bgRemove";
import { unwrap } from "../../../utils/errors";

function api() {
  if (!window.bgRemoveAPI) {
    throw new Error("Background Remover API is unavailable. Restart the application.");
  }
  return window.bgRemoveAPI;
}

export const bgRemoveService = {
  getStatus: () => unwrap(api().getStatus()),
  downloadModel: () => unwrap(api().downloadModel()),
  cancelDownload: () => unwrap(api().cancelDownload()),
  pickImages: () => unwrap(api().pickImages()),
  pickBackgroundImage: () => unwrap(api().pickBackgroundImage()),
  importDropped: (input: { name?: string; mimeType: string; data: string }) =>
    unwrap(api().importDropped(input)),
  loadImage: (filePath: string) => unwrap(api().loadImage(filePath)),
  process: (sourcePath: string, requestId: string) =>
    unwrap(api().process(sourcePath, requestId)),
  cancel: (requestId: string | null) => unwrap(api().cancel(requestId)),
  previewCompose: (input: BgRemoveComposeInput) => unwrap(api().previewCompose(input)),
  exportImage: (input: BgRemoveComposeInput & { format: BgRemoveFormat }) =>
    unwrap(api().exportImage(input)),
  onProgress: (callback: (event: BgRemoveProgressEvent) => void) => api().onProgress(callback),
  onModelProgress: (callback: (event: BgRemoveProgressEvent) => void) =>
    api().onModelProgress(callback),
};

export type { BgRemoveImageInfo, BgRemoveModelStatus, BgRemoveProcessResponse, BgRemoveStatus };
