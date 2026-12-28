import { useEffect, useState } from "react";
import { getErrorMessage } from "../../../utils/errors";
import { todoService } from "../services/todoService";
import type { ProjectActivity, TaskList } from "../types/todo";

interface ProjectDetailsState {
  lists: TaskList[];
  activities: ProjectActivity[];
  loading: boolean;
  error: string | null;
}

export function useProjectDetails(projectId: string) {
  const [state, setState] = useState<ProjectDetailsState>({
    lists: [],
    activities: [],
    loading: true,
    error: null,
  });

  useEffect(() => {
    let cancelled = false;
    Promise.all([todoService.getTaskLists(projectId), todoService.getProjectActivities(projectId)])
      .then(([lists, activities]) => {
        if (!cancelled) {
          setState({ lists, activities, loading: false, error: null });
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setState((current) => ({
            ...current,
            loading: false,
            error: getErrorMessage(error, "Could not load project details."),
          }));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  return state;
}
