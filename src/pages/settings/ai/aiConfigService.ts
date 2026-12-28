import { unwrap } from "../../../utils/errors";
import type { Assignment, ModelInput, ProviderInput, PurposeId, AiPreferences } from "./types";

function api() {
  if (!window.aiConfigAPI) {
    throw new Error("AI settings are unavailable. Restart the application.");
  }
  return window.aiConfigAPI;
}

export const aiConfigService = {
  get: () => unwrap(api().get()),
  saveProvider: (input: ProviderInput) => unwrap(api().saveProvider(input)),
  deleteProvider: (id: string) => unwrap(api().deleteProvider(id)),
  testProvider: (id: string) => unwrap(api().testProvider(id)),
  previewModels: (input: ProviderInput) => unwrap(api().previewModels(input)),
  discoverModels: (id: string) => unwrap(api().discoverModels(id)),
  addDiscovered: (id: string, modelIds: string[]) => unwrap(api().addDiscovered(id, modelIds)),
  saveModel: (input: ModelInput) => unwrap(api().saveModel(input)),
  deleteModel: (id: string) => unwrap(api().deleteModel(id)),
  testModel: (id: string) => unwrap(api().testModel(id)),
  saveAssignment: (purpose: PurposeId, input: Partial<Assignment>) => unwrap(api().saveAssignment(purpose, input)),
  savePreferences: (input: Partial<AiPreferences>) => unwrap(api().savePreferences(input)),
  getUsage: () => unwrap(api().getUsage()),
  clearUsage: () => unwrap(api().clearUsage()),
};
