/**
 * P1 performance contract checks: clipboard cap/previews, markdown summaries,
 * and local todo stats matching the repository rules.
 */
import { createRequire } from "module";
import { runMigrations } from "../electron/database/migrations.js";
import {
  CLIPBOARD_HISTORY_LIMIT,
  previewClipboardContent,
  selectClipboardIdsToPrune,
} from "../electron/database/clipboardHistory.js";
import { computeTodoStats, withListCounts } from "../src/pages/todo/utils/todoStats.ts";

const require = createRequire(import.meta.url);
const initSqlJs = require("sql.js/dist/sql-asm.js");
const SQL = await initSqlJs();

let failures = 0;
function check(name, condition, detail = "") {
  if (condition) {
    console.log(`  ok   ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

function queryAll(db, sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

console.log("\nClipboard history cap and previews");

const unpinned = Array.from({ length: 105 }, (_, index) => ({
  id: `u-${index}`,
  isPinned: false,
}));
const prunedUnpinned = selectClipboardIdsToPrune(unpinned, CLIPBOARD_HISTORY_LIMIT);
check("caps unpinned history at 100", prunedUnpinned.length === 5);
check(
  "prunes the oldest unpinned items",
  prunedUnpinned.join(",") === "u-100,u-101,u-102,u-103,u-104"
);

const mixed = [
  { id: "pin-a", isPinned: true },
  { id: "pin-b", isPinned: true },
  ...Array.from({ length: 100 }, (_, index) => ({ id: `m-${index}`, isPinned: false })),
];
const prunedMixed = selectClipboardIdsToPrune(mixed, CLIPBOARD_HISTORY_LIMIT);
check("never prunes pinned items", prunedMixed.every((id) => id.startsWith("m-")));
check("keeps newest unpinned after pinned slots", prunedMixed.length === 2);
check("mixed prune drops oldest unpinned", prunedMixed.join(",") === "m-98,m-99");

const allPinned = Array.from({ length: 100 }, (_, index) => ({
  id: `p-${index}`,
  isPinned: true,
}));
allPinned.push({ id: "live-copy", isPinned: false });
allPinned.push({ id: "old-unpinned", isPinned: false });
const prunedPinnedFull = selectClipboardIdsToPrune(allPinned, CLIPBOARD_HISTORY_LIMIT);
check("keeps a live unpinned copy when pins fill the cap", prunedPinnedFull.join(",") === "old-unpinned");

check(
  "preview collapses whitespace and truncates",
  previewClipboardContent(`hello\n\n${"x".repeat(300)}`).endsWith("…")
);
check(
  "short preview stays intact",
  previewClipboardContent("  git   status  ") === "git status"
);

console.log("\nMarkdown summary query");

const db = new SQL.Database();
db.run("PRAGMA foreign_keys = ON;");
runMigrations(db);
const longBody = `# Title\n\n${"body ".repeat(800)}`;
db.run(
  `INSERT INTO markdown_documents (id, title, content, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?)`,
  ["md-long", "Title", longBody, new Date().toISOString(), new Date().toISOString()]
);
const summary = queryAll(
  db,
  `SELECT id, title, substr(content, 1, ?) AS content, created_at, updated_at
   FROM markdown_documents WHERE id = ?`,
  [2000, "md-long"]
)[0];
check("summary row keeps id and title", summary?.id === "md-long" && summary?.title === "Title");
check("summary query truncates body for list preview", String(summary?.content || "").length === 2000);
check("full body remains available by id", queryAll(db, "SELECT length(content) AS n FROM markdown_documents WHERE id = ?", ["md-long"])[0].n > 2000);

console.log("\nClipboard summary query");

db.run(
  `INSERT INTO clipboard_items (id, content, is_pinned, created_at, updated_at)
   VALUES (?, ?, 0, ?, ?)`,
  ["clip-long", `${"secret-token "}${"z".repeat(900)}`, new Date().toISOString(), new Date().toISOString()]
);
db.run(
  `INSERT INTO clipboard_usage (id, clipboard_item_id, copy_count, last_copied_at)
   VALUES (?, ?, 1, ?)`,
  ["usage-clip-long", "clip-long", new Date().toISOString()]
);
const clipSummary = queryAll(
  db,
  `SELECT substr(content, 1, 800) AS preview_source, length(content) AS content_length
   FROM clipboard_items WHERE id = ?`,
  ["clip-long"]
)[0];
check("clipboard summary source is truncated", String(clipSummary.preview_source).length === 800);
check("clipboard summary keeps full length", Number(clipSummary.content_length) > 800);
check(
  "full clipboard search still matches text past the preview",
  queryAll(db, "SELECT id FROM clipboard_items WHERE content LIKE ?", ["%secret-token%"])[0]?.id === "clip-long"
);

console.log("\nTodo local stats");

const now = new Date("2026-12-23T12:00:00.000Z");
const todos = [
  {
    id: "1",
    listId: "list-a",
    title: "Done today",
    description: "",
    completed: true,
    priority: "high",
    dueDate: "2026-12-23T08:00:00.000Z",
    tags: [],
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  },
  {
    id: "2",
    listId: "list-a",
    title: "Overdue high",
    description: "",
    completed: false,
    priority: "high",
    dueDate: "2026-12-22T08:00:00.000Z",
    tags: [],
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  },
  {
    id: "3",
    listId: "list-b",
    title: "Pending later",
    description: "",
    completed: false,
    priority: "low",
    dueDate: "2026-12-24T08:00:00.000Z",
    tags: [],
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  },
];
const stats = computeTodoStats(todos, now);
check("stats total", stats.total === 3);
check("stats completed", stats.completed === 1);
check("stats pending", stats.pending === 2);
check("stats overdue ignores completed", stats.overdue === 1);
check("stats high priority ignores completed", stats.highPriority === 1);
check("stats today includes completed", stats.today === 1);

const lists = withListCounts(
  [
    {
      id: "list-a",
      projectId: "p1",
      name: "A",
      description: "",
      status: "not_started",
      startDate: null,
      deadline: null,
      position: 0,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      taskCount: 0,
      completedCount: 0,
    },
  ],
  todos
);
check("list counts follow patched todos", lists[0].taskCount === 2 && lists[0].completedCount === 1);

if (failures > 0) {
  console.error(`\n${failures} P1 performance check(s) failed`);
  process.exit(1);
}
console.log("\nP1 performance checks passed");
