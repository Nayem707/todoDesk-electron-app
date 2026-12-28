/**
 * Project status derivation and project activity history against the real repositories.
 */
import { createRequire, registerHooks } from "module";
import { runMigrations } from "../electron/database/migrations.js";
import { ipcFailure } from "../electron/ipc/ipcError.js";
import { deriveProjectStatus } from "../src/pages/todo/utils/projectStatus.ts";

const require = createRequire(import.meta.url);
const initSqlJs = require("sql.js/dist/sql-asm.js");
const SQL = await initSqlJs();

globalThis.__db = new SQL.Database();
globalThis.__db.run("PRAGMA foreign_keys = ON;");
runMigrations(globalThis.__db);

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith("/electron/database/connection.js")) {
      return {
        format: "module",
        shortCircuit: true,
        source: "export const getDb = () => globalThis.__db; export const schedulePersist = () => {};",
      };
    }
    return nextLoad(url, context);
  },
});

const projects = await import("../electron/database/projectRepository.js");
const todos = await import("../electron/database/todoRepository.js");
const { getProjectActivities } = await import("../electron/database/projectActivityRepository.js");

let failures = 0;
function check(name, condition, detail = "") {
  if (condition) {
    console.log(`  ok   ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function failure(fn) {
  try {
    fn();
    return null;
  } catch (error) {
    return ipcFailure(error);
  }
}

const statusOf = (id) => deriveProjectStatus(projects.getProjectById(id).lists);
const derive = (...statuses) => deriveProjectStatus(statuses.map((status) => ({ status })));

console.log("\nProject status derivation");
check("no lists", derive() === "empty");
check("all not started", derive("not_started", "not_started") === "not_started");
check("any running is active", derive("completed", "running", "on_hold") === "active");
check("all completed", derive("completed", "completed") === "completed");
check("on hold without running", derive("completed", "on_hold", "not_started") === "on_hold");
check("completed and not started is in progress", derive("completed", "not_started") === "in_progress");

console.log("\nActivity tracking");
const inbox = projects.getAllProjects()[0];
check("migration creates no history", getProjectActivities(inbox.id).length === 0);

const project = projects.createProject({ name: "Website" });
const general = project.lists[0];
const dev = projects.createTaskList(project.id, { name: "Development" });
check("new project is not started", statusOf(project.id) === "not_started");
check(
  "created lists are recorded",
  getProjectActivities(project.id).map((a) => a.taskListName).join() === "Development,General"
);

projects.updateTaskList(dev.id, { status: "running" });
check("running list makes project active", statusOf(project.id) === "active");
const change = getProjectActivities(project.id)[0];
check("status change type", change.activityType === "list_status_changed");
check("old and new status stored", change.oldValue === "not_started" && change.newValue === "running");
check("status change description", change.description === "Development: Not Started → Running");
check("status change has project, list and time", change.projectId === project.id && change.taskListId === dev.id && Boolean(change.createdAt));

const count = getProjectActivities(project.id).length;
projects.updateTaskList(dev.id, { status: "running" });
projects.updateTaskList(dev.id, { name: "Development", description: "" });
check("unchanged updates add no activity", getProjectActivities(project.id).length === count);

projects.updateTaskList(dev.id, { status: "on_hold" });
check("on hold list makes project on hold", statusOf(project.id) === "on_hold");
projects.updateTaskList(dev.id, { status: "completed" });
check("mixed completed and not started", statusOf(project.id) === "in_progress");
projects.updateTaskList(general.id, { status: "completed" });
check("all completed lists complete the project", statusOf(project.id) === "completed");

projects.updateTaskList(dev.id, { name: "Engineering" });
const rename = getProjectActivities(project.id)[0];
check("update recorded with rename", rename.activityType === "list_updated" && rename.oldValue === "Development" && rename.newValue === "Engineering");

projects.updateTaskList(dev.id, { description: "Build", status: "running" });
const [latest, previous] = getProjectActivities(project.id);
check("combined update records both", latest.activityType === "list_status_changed" && previous.activityType === "list_updated");

todos.createTodo({ listId: dev.id, title: "Ship" });
projects.deleteTaskList(dev.id);
const history = getProjectActivities(project.id);
check("deletion recorded", history[0].activityType === "list_deleted" && history[0].taskListName === "Engineering");
check("deleted list history kept", history.some((a) => a.id === change.id && a.taskListName === "Development"));
check("history is newest first", history.every((a, i) => i === 0 || history[i - 1].createdAt >= a.createdAt));

console.log("\nResource links");
check("existing projects have no links", inbox.resourceLinks.length === 0);
const linked = projects.createProject({
  name: "Linked",
  resourceLinks: [{ label: " Spec ", url: "docs.google.com/document/d/1" }],
});
check(
  "links saved and normalized",
  linked.resourceLinks[0].label === "Spec" && linked.resourceLinks[0].url === "https://docs.google.com/document/d/1"
);
check("links kept on partial update", projects.updateProject(linked.id, { name: "Renamed" }).resourceLinks.length === 1);
check("links cleared", projects.updateProject(linked.id, { resourceLinks: [] }).resourceLinks.length === 0);
for (const url of ["javascript:alert(1)", "file:///C:/x", "not a link", ""]) {
  check(`rejects link "${url}"`, failure(() => projects.updateProject(linked.id, { resourceLinks: [{ url }] }))?.category === "validation");
}
projects.deleteProject(linked.id);

console.log("\nAdditional tasks");
const plain = todos.createTodo({ listId: general.id, title: "Plain" });
const extra = todos.createTodo({ listId: general.id, title: "Extra", additional: true });
check("defaults to false", plain.additional === false);
check("additional saved", todos.getTodoById(extra.id).additional === true);
check("kept when toggled", todos.toggleTodo(extra.id).additional === true);
check("can be cleared", todos.updateTodo(extra.id, { additional: false }).additional === false);

console.log("\nFailures and persistence");
check("invalid project id", failure(() => getProjectActivities({}))?.category === "validation");
check("unknown project", failure(() => getProjectActivities("missing"))?.category === "not_found");
check("invalid status", failure(() => projects.updateTaskList(general.id, { status: "done" }))?.category === "validation");

globalThis.__db.run(
  "CREATE TRIGGER fail_activity BEFORE INSERT ON project_activities BEGIN SELECT RAISE(ABORT, 'boom'); END;"
);
const originalError = console.error;
console.error = () => {};
const failed = failure(() => projects.updateTaskList(general.id, { status: "running" }));
const failedCreate = failure(() => projects.createTaskList(project.id, { name: "Nope" }));
console.error = originalError;
check("write failure is a database error", failed?.category === "database" && failedCreate?.category === "database");
check("status rolled back with activity", projects.getListById(general.id).status === "completed");
check("create rolled back with activity", projects.getListsByProject(project.id).length === 1);
globalThis.__db.run("DROP TRIGGER fail_activity;");

const exported = globalThis.__db.export();
globalThis.__db = new SQL.Database(exported);
globalThis.__db.run("PRAGMA foreign_keys = ON;");
runMigrations(globalThis.__db);
check("history survives reload", getProjectActivities(project.id).length === history.length);

projects.deleteProject(project.id);
const remaining = globalThis.__db.exec("SELECT COUNT(*) FROM project_activities")[0].values[0][0];
check("deleting a project removes its history", remaining === 0);

globalThis.__db.run("DROP TABLE project_activities;");
console.error = () => {};
const readFailed = failure(() => getProjectActivities(inbox.id));
console.error = originalError;
check("read failure is a database error", readFailed?.category === "database");

if (failures > 0) {
  console.error(`\n${failures} project activity check(s) failed`);
  process.exit(1);
}
console.log("\nproject activity checks passed");
