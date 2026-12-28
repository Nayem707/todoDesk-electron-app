import type { Project } from "../types/todo";
import { deriveProjectStatus } from "../utils/projectStatus";
import { ScheduledCard } from "./ScheduledCard";
import { PROJECT_STATUS } from "./StatusBadge";

interface ProjectCardProps {
  project: Project;
  onOpen: (project: Project) => void;
  onView: (project: Project) => void;
  onEdit: (project: Project) => void;
  onDelete: (project: Project) => void;
}

export function ProjectCard({
  project,
  onOpen,
  onView,
  onEdit,
  onDelete,
}: ProjectCardProps) {
  const progress =
    project.taskCount > 0
      ? Math.round((project.completedCount / project.taskCount) * 100)
      : 0;
  const progressSummary = `${project.listCount} ${
    project.listCount === 1 ? "list" : "lists"
  } | ${project.completedCount}/${project.taskCount} ${
    project.taskCount === 1 ? "task" : "tasks"
  } done!`;

  return (
    <ScheduledCard
      entityLabel="Project"
      title={project.name}
      description={project.description}
      items={project.lists}
      badge={PROJECT_STATUS[deriveProjectStatus(project.lists)]}
      onView={() => onView(project)}
      progress={progress}
      progressSummary={progressSummary}
      startDate={project.startDate}
      deadline={project.deadline}
      editActionLabel="Edit project"
      onOpen={() => onOpen(project)}
      onEdit={() => onEdit(project)}
      onDelete={() => onDelete(project)}
    />
  );
}
