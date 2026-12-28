import crypto from "crypto";
import { getDb } from "./connection.js";
import { IpcError } from "../ipc/ipcError.js";

const STATUS_LABELS = {
  not_started: "Not Started",
  running: "Running",
  on_hold: "On Hold",
  completed: "Completed",
};

const FIELD_LABELS = {
  name: "name",
  description: "description",
  startDate: "start date",
  deadline: "deadline",
};

function insert(db, list, activityType, description, createdAt, oldValue = null, newValue = null) {
  db.run(
    `INSERT INTO project_activities
      (id, projectId, taskListId, taskListName, activityType, oldValue, newValue, description, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      crypto.randomUUID(),
      list.projectId,
      list.id,
      list.name,
      activityType,
      oldValue,
      newValue,
      description,
      createdAt,
    ]
  );
}

/** The record* helpers write inside the caller's transaction. */
export function recordListCreated(db, list, createdAt) {
  insert(db, list, "list_created", `${list.name} was created`, createdAt, null, list.status);
}

export function recordListDeleted(db, list, createdAt) {
  insert(db, list, "list_deleted", `${list.name} was deleted`, createdAt, list.status, null);
}

export function recordListChanges(db, before, after, createdAt) {
  const changed = Object.keys(FIELD_LABELS).filter((field) => before[field] !== after[field]);
  if (changed.length > 0) {
    const renamed = changed.includes("name");
    insert(
      db,
      after,
      "list_updated",
      `${after.name}: updated ${changed.map((field) => FIELD_LABELS[field]).join(", ")}`,
      createdAt,
      renamed ? before.name : null,
      renamed ? after.name : null
    );
  }
  if (before.status !== after.status) {
    insert(
      db,
      after,
      "list_status_changed",
      `${after.name}: ${STATUS_LABELS[before.status]} → ${STATUS_LABELS[after.status]}`,
      createdAt,
      before.status,
      after.status
    );
  }
}

export function getProjectActivities(projectId) {
  if (typeof projectId !== "string" || !projectId.trim() || projectId.length > 100) {
    throw new IpcError("VALIDATION_ERROR", "Project id is invalid.", "validation");
  }
  const db = getDb();
  const rows = [];
  try {
    const project = db.prepare("SELECT id FROM projects WHERE id = ?");
    project.bind([projectId]);
    const exists = project.step();
    project.free();
    if (!exists) {
      throw new IpcError("NOT_FOUND", "Project not found.", "not_found");
    }
    const stmt = db.prepare(
      `SELECT * FROM project_activities WHERE projectId = ?
       ORDER BY createdAt DESC, rowid DESC`
    );
    stmt.bind([projectId]);
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    stmt.free();
  } catch (error) {
    if (error instanceof IpcError) {
      throw error;
    }
    console.error("[project activities] read failed", error);
    throw new IpcError("DATABASE_ERROR", "Could not load project activity. Try again.", "database");
  }
  return rows;
}
