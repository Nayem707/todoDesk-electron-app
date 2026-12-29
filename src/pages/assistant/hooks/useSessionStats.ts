import { useEffect, useState } from "react";
import { getErrorMessage } from "../../../utils/errors";
import { aiService } from "../services/aiService";
import type { AiMode, AiSessionStats } from "../types/ai";

export function useSessionStats(conversationId: string | null, purpose: AiMode, revision: string, enabled: boolean) {
  const [stats, setStats] = useState<AiSessionStats | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled || !conversationId) {
      setStats(null);
      setError("");
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void aiService
      .getSessionStats(conversationId, purpose)
      .then((next) => {
        if (!cancelled) {
          setStats(next);
          setError("");
        }
      })
      .catch((loadError) => {
        if (!cancelled) {
          setError(getErrorMessage(loadError, "Could not load session stats."));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [conversationId, enabled, purpose, revision]);

  return { stats, error, loading };
}
