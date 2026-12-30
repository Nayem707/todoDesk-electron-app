# TodoDesk

TodoDesk is a desktop todo application. It runs as a native window on Windows, macOS, and Linux. Tasks are stored on your computer, not in the cloud.

Tasks are organized into projects and task lists. You can create, edit, complete, search, filter, and sort tasks. Each task can have a priority, due date, description, tags, and an additional-task flag. Projects have deadlines, resource links, a derived status, and an activity history. The app also includes a clipboard history manager, a Markdown editor with live preview, a local AI assistant, web analyze tools (scanner, audit, traceroute, SEO Toolkit), malware scanner, quiz, a local background remover (U²-Net / ONNX), settings, light/dark theme, and a custom title bar (minimize, maximize, close).

This README is written for beginners. You do not need prior Electron experience to follow the setup steps.

---

## What this project uses

| Piece                  | Role                                                             |
| ---------------------- | ---------------------------------------------------------------- |
| **Electron**           | Turns the web UI into a desktop app (window, menus, local files) |
| **React + TypeScript** | The user interface                                               |
| **Vite**               | Fast development server and production bundler for the UI        |
| **Tailwind CSS**       | Styling                                                          |
| **Motion**             | Animations for modals, the project details drawer, and sidebars  |
| **sql.js (SQLite)**    | Local database stored as a file on disk                          |
| **react-markdown**     | Live Markdown preview (GFM + line breaks)                        |
| **IPC + preload**      | Safe communication between the UI and the desktop/main process   |

Important security rule: the React UI **cannot** talk to the file system or database directly. Only the Electron main process can. The UI asks for data through a small, explicit API.

---

## Requirements

Install these before you start:

1. **[Node.js](https://nodejs.org/)** 22.15 or newer (includes `npm`; some test scripts need this version)
2. **npm** (comes with Node.js)
3. Git (optional, only if you clone the repository)

Check that they work:

```bash
node -v
npm -v
```

On Windows, use **PowerShell** or **Command Prompt** in the project folder.

---

## Installation

1. Open a terminal in the project folder:

```bash
cd path/to/app
```

2. Install dependencies:

```bash
npm install
```

This downloads Electron, React, Vite, and the other packages into `node_modules/`.

If `npm install` finishes but `electron.exe` is missing (some npm setups skip install scripts), approve Electron’s installer and run install again:

```bash
npm install-scripts approve electron esbuild electron-winstaller
npm install
```

---

## Development setup

Start the app in development mode:

```bash
npm run dev
```

What this does:

1. Vite starts the React UI at `http://127.0.0.1:5173`
2. A helper script waits until that server is ready
3. Electron opens the TodoDesk window and loads the UI

Leave the terminal open while you work. If you change React files, the window updates automatically (hot reload). Changes in `electron/` (main process, preload, database) need a restart of `npm run dev`.

### Useful scripts

| Command              | What it does                                              |
| -------------------- | --------------------------------------------------------- |
| `npm run dev`        | Run the desktop app for development                       |
| `npm run build`      | Type-check TypeScript and build the UI for production     |
| `npm run test:db`    | Run a small SQLite create/read/update/delete smoke test   |
| `npm run test:project-activity` | Test project status, activity history, and additional tasks |
| `npm run dist`       | Build the UI and package an installer for your current OS |
| `npm run dist:win`   | Package a Windows `.exe` installer                        |
| `npm run dist:mac`   | Package a macOS `.dmg`                                    |
| `npm run dist:linux` | Package a Linux AppImage                                  |

Other test scripts: `test:p1`, `test:p2`, `test:web-scanner`, `test:audit`, `test:traceroute`, `test:seo`, `test:scanner`, `test:bg-remove`, `test:quiz`, and `test:ai`. Run any of them with `npm run <name>`.

Stop the app with `Ctrl+C` in the terminal, or close the TodoDesk window.

---

## Usage

### First launch

When the window opens you will see:

- A **custom title bar** (minimize, maximize/restore, close)
- A **sidebar** with Todo, Clipboard, Markdown, Assistant, Web Analyze, Scanner, BG Remover, Quiz, and Settings
- The **Projects** page, with a default **Inbox** project and its **General** task list

Projects, tasks, clipboard history, and saved Markdown documents persist after you close and reopen the app. TodoDesk also reopens the screen you were last using.

### Projects

Todo works in three levels: **Projects → Task lists → Tasks**.

Click **Create Project** to add a project with a name (required) and optional description, start date, deadline, and resource links. Use **Add link** and **Add more** to attach up to 20 links, such as Google Docs or Figma. Each new project starts with a **General** task list.

The Projects page shows overview cards (Projects, Active, Completed, Overdue, Total tasks) and lets you:

- **Search** by project name, description, or task list name
- **Filter:** All, Active, In Progress, Not Started, On Hold, Completed, Overdue
- **Sort:** Oldest, Newest, Recently updated, Deadline, Alphabetical, Progress

Each project card shows its dates, status, progress, and task lists. A check mark means the list is completed. Click a card to open the project, or use its menu to edit or delete it.

**Project details drawer**

Click the eye icon on a project card, or **Details** inside a project, to open a drawer on the right. It shows:

- **Overview:** start date, deadline, task lists, and task counts
- **Description**
- **Resource links**, which open in your browser
- **Task lists** with their status and progress
- **Activity:** a history of task lists being created, updated, deleted, or changing status

### Task lists

Open a project to see its overview cards and task lists. Click **New List** to add a list with a name, optional description, start date, and end date.

Each list has a status you can change from its card: **Not Started**, **Running**, **On Hold**, or **Completed**. A completed list always shows 100% progress. Every project keeps at least one list.

A project's status is worked out from its lists, checked in this order:

| Project status  | When                                                          |
| --------------- | ------------------------------------------------------------- |
| **No Lists**    | The project has no lists                                      |
| **Active**      | Any list is Running                                           |
| **Completed**   | Every list is Completed (project progress shows 100%)         |
| **Not Started** | Every list is Not Started                                     |
| **On Hold**     | Any list is On Hold                                           |
| **In Progress** | The lists are a mix of Completed and Not Started              |

### Create a task

1. Open a project, then a task list
2. Click **New Task** (or press `Ctrl+N` / `Cmd+N`)
3. Enter a **title** (required)
4. Optionally add a description, priority, due date, and tags
5. Check **Additional task** if the task is extra work
6. Click **Create task**

Empty titles are rejected. Tags: type a word and press Enter or a comma.

### Edit, complete, or delete

Each task card has:

- A checkbox to mark it complete / incomplete
- An edit button
- A delete button
- Its priority, due date, and tags, plus an **Additional** badge after the date when the task is marked additional

Completed tasks look visually distinct (muted + strikethrough) and stay below incomplete tasks.

If **Confirm before deleting tasks** is enabled in Settings, delete asks for confirmation first.

### Search, filter, and sort

Inside a task list you can:

- **Search** by title, description, or tags (`Ctrl+F` / `Cmd+F`)
- **Filter:** All, Pending, Completed, High / Medium / Low Priority, Today, Upcoming, Overdue, Additional
- **Sort:** Newest, Oldest, Due Date, Priority, Alphabetical

The project and task filter dropdowns show how many items match each option.

### Clipboard

Click **Clipboard** in the sidebar. TodoDesk watches the system clipboard and saves new copied text locally.

- Identical text is stored once; the use count goes up instead
- Click a card to copy that text again (this also increases the count, without adding a duplicate)
- Pin / unpin items; delete removes an item immediately (no confirmation)
- Search filters clipboard content

**Filter / sort bar** (next to search):

| Control  | Behavior                            |
| -------- | ----------------------------------- |
| **All**  | Show every clipboard item (default) |
| **Pin**  | Show only pinned items              |
| **Sort** | Last Copied ↓ / ↑, Copy Count ↓ / ↑ |

Default state on first use (later visits remember your last choice):

- **All** is selected
- Sort is **Last Copied ↓** (`last_copied_at` newest first)

So the most recently copied item appears at the top. After **Copy Again**, that item moves to the top when using the default sort. Sorting only changes the display order; it does not rewrite database rows.

Copying from inside TodoDesk (**click a card**) does not create a second history row.

### Markdown

Click **Markdown** in the sidebar for a live Markdown editor.

- Split layout by default: **Editor** on the left, **Preview** on the right
- On smaller screens, use the **Edit / Preview** tabs to switch panes
- Actions: **Saved list**, **Copy**, **Clear**, **Save**
- Preview supports headings, bold/italic, links, lists, blockquotes, code, tables, and more (`react-markdown` + GFM)

**Save**

- Saves the current content into the local SQLite database
- Title is taken from the first heading or first line of text
- Saving the same content again updates the existing document instead of creating a duplicate
- Opening a saved item and saving again updates that document

**Saved list**

- Opens a clipboard-style list of saved documents
- Each card shows title, snippet, updated time, **Edit**, and **Delete**
- **Edit** loads the document into the editor
- **Back to editor** returns to the split view

### Assistant

Click **Assistant** in the sidebar to chat with your configured AI model. By default this is a local [Ollama](https://ollama.com/) model.

Conversations and messages are stored in the local sql.js database (`ai_conversations`, `ai_messages`). They survive page changes, reloads, and app restarts.

The renderer never calls an AI provider or the database directly. The flow is:

```text
Assistant page → preload aiAPI → IPC → AI service → AI Task Router → provider adapter
```

```text
User message → save → load history → assigned model → save assistant reply
```

Default chat model: `llama3.2`. Default image model: `qwen2.5vl`. Change them in **Settings → Purposes**.

To use the defaults:

```bash
ollama serve
ollama pull llama3.2
ollama pull qwen2.5vl   # only needed for image messages
```

Then open Assistant:

- **New Chat** creates a conversation (title updates from the first user message)
- Selecting a conversation loads its messages from the database
- Attach a PNG, JPG, WEBP, or GIF image to ask about it
- Delete removes the conversation and its messages
- If the model fails after the user message is saved, the message stays and **Retry** regenerates the reply
- **Auto** in the model selector picks a model for each message from the prompt type, chat length against each context window, recent failures and rate limits, speed, and price. If that model fails, it tries up to two others.
- The mode selector offers Image Generation, Writing, Planning, Brainstorming, and Learning, which pick a default model on their own. Coding & Reasoning, Summarization, and Translation appear once assigned a model.
- Image Generation works with Google Gemini, OpenRouter, OpenAI, and OpenAI-compatible `/images/generations` endpoints. The first use adds one default image model per Gemini, OpenRouter, or OpenAI provider. Generated images are saved with the chat.
- The eye button opens a right-side panel with this chat’s model usage, session summary, and activity, including model switches

If the provider is stopped, or the model is missing, the page shows a short error instead of a stack trace.

### Web Analyze

Click **Web Analyze** in the sidebar and pick a tool:

- **Web Scanner:** security posture, including TLS, headers, DNS, exposures, and reputation heuristics
- **Web Audit:** a page's SEO, accessibility, performance, security, HTML, links, and images
- **Traceroute:** the network path from your computer to a destination
- **SEO Toolkit:** sitemaps, site crawl, SEO reports, and Google Search Console (see [docs/SEO_TOOLKIT.md](docs/SEO_TOOLKIT.md))

### Scanner

Click **Scanner** in the sidebar to scan files locally with hash signatures, static heuristics, and optional ClamAV. It has **Scan**, **History**, and **Quarantine** tabs. See [docs/MALWARE_SCANNER_IMPLEMENTATION.md](docs/MALWARE_SCANNER_IMPLEMENTATION.md).

### BG Remover

Click **BG Remover** in the sidebar to remove image backgrounds on your computer with U²-Net. The model is downloaded the first time you use it. See [docs/BACKGROUND_REMOVER.md](docs/BACKGROUND_REMOVER.md).

### Quiz

Click **Quiz** in the sidebar to generate quizzes with the Quiz Generation model, take them with an optional timer, and track your progress. The **History** tab can be filtered by topic, difficulty, date, and score. Choose the model in **AI Settings**.

### Keyboard shortcuts

| Shortcut           | Action                         |
| ------------------ | ------------------------------ |
| `Ctrl+N` / `Cmd+N` | New task (inside a task list)  |
| `Ctrl+F` / `Cmd+F` | Focus search                   |
| `Ctrl+Enter` / `Cmd+Enter` | Save the task form from the title field |
| `Esc`              | Close the open task modal, delete dialog, details drawer, or dropdown |
| `↑` / `↓`          | Move through an open filter or sort dropdown |

### Settings

- **Theme:** Light, Dark, or System
- **Confirm before deleting tasks** (applies to projects, task lists, and tasks; clipboard and Markdown delete are instant)
- **Clear completed** or **Clear all tasks** (both ask for confirmation)
- App name, version, and storage location
- **AI Models:** Ollama, LM Studio, OpenAI, Anthropic, Gemini, OpenRouter, and OpenAI-compatible providers. API keys are encrypted with the OS keychain.
- **Purposes:** a primary and optional fallback model for each AI feature
- **AI Preferences:** fallback, timeout, retries, streaming, conversation persistence, and error detail
- **Usage & Status:** a daily token graph, date and model filters, combined and per-model context against each limit, request counts, response times, cost when pricing is known, and fallback history

---

## Architecture

TodoDesk is split into two sides:

```text
Electron main process          (Node.js: window, files, SQLite)
        ↓
Preload script                 (contextBridge — the only bridge)
        ↓
Secure APIs                    window.todoAPI / settingsAPI / clipboardAPI / … (one per feature)
        ↓
React renderer                 (the UI you see)
```

The renderer runs with:

- `contextIsolation: true`
- `nodeIntegration: false`

That means React cannot use Node.js APIs. It must call the methods exposed in `electron/preload.cjs`.

### Data flow for a typical action

Example: creating a task

1. You submit the form in React
2. `todoService.create()` calls `window.todoAPI.createTodo(...)`
3. The preload script sends an IPC message (`todos:create`)
4. The main process validates the input and writes to SQLite
5. The result is returned to React as `{ ok: true, data }` or a structured error
6. `unwrap()` in `src/utils/errors.ts` returns the data or throws an `AppError`
7. React updates its state with the saved task

The database is the source of truth. React state is only the current UI snapshot.

### Project structure

```text
app/
├── electron/                 # Desktop / main process
│   ├── main.js               # Window, security, app lifecycle, clipboard watcher start/stop
│   ├── preload.cjs           # Exposes one API per feature to the renderer
│   ├── clipboardWatcher.js   # Polls OS clipboard; ignores TodoDesk “copy again”
│   ├── sessionStore.js       # Remembers the last UI session
│   ├── windowState.js        # Remembers window size and position
│   ├── ipc/
│   │   ├── register.js       # IPC handlers (errors wrapped, never swallowed)
│   │   └── ipcError.js       # Structured IPC errors
│   ├── database/
│   │   ├── connection.js     # Open / save the SQLite file
│   │   ├── migrations.js     # Schema versioning
│   │   ├── projectRepository.js          # Projects and task lists
│   │   ├── projectActivityRepository.js  # Project activity history
│   │   ├── todoRepository.js
│   │   ├── todoValidation.js
│   │   └── *Repository.js    # One repository per feature
│   ├── ai/                   # AI registry, task router, provider adapters, Assistant service
│   ├── bgRemove/
│   ├── quiz/
│   ├── scanner/
│   ├── seoToolkit/
│   ├── traceroute/
│   ├── webAnalyze/
│   ├── webAudit/
│   └── webScanner/
├── src/                      # React UI (renderer)
│   ├── components/ui/        # Shared modal, dialogs, tabs, search bar, FilterDropdown
│   ├── pages/                # One folder per feature
│   │   ├── todo/             # Pages plus its own components, services, store, types, utils
│   │   ├── clipboard/
│   │   ├── markdown/
│   │   ├── assistant/
│   │   ├── webanalize/
│   │   ├── scanner/
│   │   ├── bgremover/
│   │   ├── quiz/
│   │   └── settings/
│   ├── layouts/              # Title bar, sidebar, app shell
│   ├── navigation/           # View routing
│   ├── session/              # Saves and restores the UI session
│   ├── hooks/
│   ├── utils/
│   ├── types/
│   ├── App.tsx
│   └── main.tsx
├── scripts/
│   ├── dev-electron.mjs      # Waits for Vite, then launches Electron
│   ├── smoke-db.mjs          # SQLite CRUD + clipboard + markdown + AI smoke tests
│   ├── test-*.mjs            # Feature tests
│   └── inspect-db.mjs        # Print migrations, settings, and todos from the live database
├── docs/                     # Feature notes
├── public/
├── build/icon.png
├── index.html
├── vite.config.ts
├── tailwind.config.js
└── package.json
```

### Preload API (what React is allowed to call)

A few examples (see `electron/preload.cjs` for the full list):

```javascript
window.todoAPI.getProjects();
window.todoAPI.createProject(input);
window.todoAPI.getProjectActivities(id);
window.todoAPI.getTaskLists(projectId);
window.todoAPI.createTaskList(projectId, input);
window.todoAPI.getTodos();
window.todoAPI.createTodo(todo);
window.todoAPI.updateTodo(id, todo);
window.todoAPI.deleteTodo(id);
window.todoAPI.toggleTodo(id);
window.todoAPI.clearCompleted();
window.todoAPI.clearAll();
window.todoAPI.getStats();

window.settingsAPI.getSettings();
window.settingsAPI.updateSettings(patch);

window.clipboardAPI.getItems();
window.clipboardAPI.copyAgain(id);
window.clipboardAPI.deleteItem(id);
window.clipboardAPI.togglePin(id);

window.markdownAPI.getDocuments();
window.markdownAPI.saveDocument({ id, content });
window.markdownAPI.deleteDocument(id);

window.aiAPI.getStatus();
window.aiAPI.createConversation();
window.aiAPI.sendMessage(conversationId, content);

window.windowAPI.minimize();
window.windowAPI.maximize();
window.windowAPI.close();
```

The other exposed APIs are `sessionAPI`, `webScannerAPI`, `webAuditAPI`, `seoToolkitAPI`, `tracerouteAPI`, `quizAPI`, `scannerAPI`, and `bgRemoveAPI`.

---

## Database

TodoDesk uses **SQLite** through [sql.js](https://sql.js.org/). The database lives in a file on disk. Closing the app does not delete your data.

### Where the file is stored

The file name is `tododesk.sqlite` inside Electron’s user-data folder:

| OS      | Typical location                                          |
| ------- | --------------------------------------------------------- |
| Windows | `C:\Users\<you>\AppData\Roaming\TodoDesk\tododesk.sqlite` |
| macOS   | `~/Library/Application Support/TodoDesk/tododesk.sqlite`  |
| Linux   | `~/.config/TodoDesk/tododesk.sqlite`                      |

Window size and position are stored next to it in `window-state.json`. Last UI session (active view, navigation context, filters, drafts, scroll) is stored in `app-session.json` in the same folder and restored on startup.

### Project and task list tables

```text
projects
  id, name, description, startDate, deadline, resourceLinks (JSON), createdAt, updatedAt

task_lists
  id, projectId, name, description, status, startDate, deadline, position, createdAt, updatedAt

project_activities
  id, projectId, taskListId, taskListName, activityType, oldValue, newValue, description, createdAt
```

`task_lists.status` is `not_started`, `running`, `on_hold`, or `completed`. Project status is calculated in the UI and is not stored. Deleting a project also deletes its lists, tasks, and activity.

### Todo fields

Each row in `todos` matches this shape:

```text
id            unique id
listId        the task list it belongs to
title         required
description   optional notes
completed     true / false
priority      low | medium | high
dueDate       ISO date string or empty
tags          JSON array of strings
additional    true / false
createdAt     ISO timestamp
updatedAt     ISO timestamp
```

Settings (theme, confirm-before-delete) are stored in a separate `settings` table.

### Clipboard tables

```text
clipboard_items
  id, content (unique), is_pinned, created_at, updated_at

clipboard_usage
  id, clipboard_item_id, copy_count, last_copied_at
```

Copying the same text again increments `copy_count` and updates `last_copied_at`. It does not insert another `clipboard_items` row.

### Markdown documents

```text
markdown_documents
  id, title, content, created_at, updated_at
```

Saving Markdown uses an auto-generated title (first heading or first line). Duplicate identical content updates the existing row instead of inserting a new one.

### How writes work

1. The main process keeps SQLite in memory (sql.js)
2. After a change, it writes the full database file back to disk
3. On the next launch, that file is loaded again

Schema changes go through `electron/database/migrations.js` so existing installs can upgrade safely.

Current migrations:

1. Todos + settings
2. Clipboard history
3. Markdown documents
4. AI conversations + messages
5. AI message images
6. Form analyses (later removed)
7. Web audits
8. Quiz system
9. Projects and task lists (replaces the old flat todos)
10. Project deadlines
11. Project start dates
12. Task list dates
13. Task list descriptions
14. Task list status
15. Malware scanner
16. Web scanner (replaces Form Assistant)
17. Traceroute history
18. SEO Toolkit history
19. Project activities
20. Project resource links
21. Additional tasks
22. AI provider registry
23. AI usage linked to a conversation
24. Assistant chat activities

### Inspect or test the database

```bash
npm run test:db
```

To print migrations, settings, and todos from the live app database:

```bash
node scripts/inspect-db.mjs
```

Do this while you are debugging. Avoid editing the `.sqlite` file by hand while the app is open; the running app may overwrite it.

---

## Production build

### 1. Build the UI

```bash
npm run build
```

This type-checks the React/TypeScript code and writes the bundled UI to `dist/`.

### 2. Package a desktop installer

For the OS you are currently using:

```bash
npm run dist
```

Or target one platform:

```bash
npm run dist:win     # Windows NSIS installer (.exe)
npm run dist:mac     # macOS disk image (.dmg)
npm run dist:linux   # Linux AppImage
```

Installers are written to the `release/` folder.

**Notes for packaging**

- Packaging for macOS from Windows (or the reverse) is limited. Build on the OS you want to ship, when possible.
- The Windows installer is NSIS: you can choose the install folder and get Start Menu / desktop shortcuts.
- `sql.js` is a normal JavaScript dependency (no native compiler needed), which keeps packaging simpler than `better-sqlite3`.

### 3. Install and run the packaged app

After `npm run dist:win`, run the installer from `release/`. The installed app works **offline** and does not need `npm run dev`.

---

## Troubleshooting

**`npm run dev` opens Vite but no window**  
Wait a few seconds. Electron starts only after `http://127.0.0.1:5173` responds. If it still fails, stop the terminal with `Ctrl+C` and run `npm run dev` again.

**A new field does not save after editing `electron/`**  
Restart `npm run dev`. Hot reload only updates the React UI.

**Electron binary missing**  
Approve install scripts (see [Installation](#installation)) and run `npm install` again.

**Tasks / clipboard / Markdown disappeared**  
They are stored in the user-data folder above, not in the project directory. Clearing that folder (or using another Windows user account) looks like an empty app.

**Port 5173 already in use**  
Another Vite process is still running (often from a previous `npm run dev` that was not stopped). Close that terminal with `Ctrl+C`, or end the Node process using port 5173, then start `npm run dev` again. Vite is configured to use port `5173` only.

**UI looks like a website in the browser**  
Open the **Electron window**, not a tab at `http://127.0.0.1:5173`. The browser tab does not have `window.todoAPI`, `window.clipboardAPI`, or `window.markdownAPI`, so saving data will fail there.

---

## License

MIT
