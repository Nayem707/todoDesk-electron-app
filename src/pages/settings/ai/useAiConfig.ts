import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { getErrorMessage } from "../../../utils/errors";
import { aiConfigService } from "./aiConfigService";
import type { AiConfigSnapshot } from "./types";

export function useAiConfig() {
  const [config, setConfig] = useState<AiConfigSnapshot | null>(null);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      setConfig(await aiConfigService.get());
      setError("");
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Could not load AI settings."));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  /** Runs a change, refreshes the snapshot, and reports the outcome. */
  const run = useCallback(
    async <T,>(action: () => Promise<T>, success?: string): Promise<T | null> => {
      try {
        const result = await action();
        await reload();
        if (success) {
          toast.success(success);
        }
        return result;
      } catch (actionError) {
        toast.error(getErrorMessage(actionError, "That change could not be saved."));
        return null;
      }
    },
    [reload]
  );

  return { config, error, reload, run };
}

export type AiConfigState = ReturnType<typeof useAiConfig>;
