const MIGRATIONS = [
  {
    version: 1,
    name: "create-todos-and-settings",
    up(db) {
      db.run(`
        CREATE TABLE IF NOT EXISTS todos (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          completed INTEGER NOT NULL DEFAULT 0,
          priority TEXT NOT NULL DEFAULT 'medium'
            CHECK (priority IN ('low', 'medium', 'high')),
          dueDate TEXT,
          tags TEXT NOT NULL DEFAULT '[]',
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL
        );
      `);

      db.run(`
        CREATE INDEX IF NOT EXISTS idx_todos_completed ON todos(completed);
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_todos_priority ON todos(priority);
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_todos_dueDate ON todos(dueDate);
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_todos_createdAt ON todos(createdAt);
      `);

      db.run(`
        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        );
      `);

      const defaults = [
        ["theme", "system"],
        ["confirmBeforeDelete", "true"],
      ];

      const insert = db.prepare(
        "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)"
      );
      for (const [key, value] of defaults) {
        insert.run([key, value]);
      }
      insert.free();
    },
  },
  {
    version: 2,
    name: "create-clipboard-history",
    up(db) {
      db.run(`
        CREATE TABLE IF NOT EXISTS clipboard_items (
          id TEXT PRIMARY KEY,
          content TEXT NOT NULL UNIQUE,
          is_pinned INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);

      db.run(`
        CREATE TABLE IF NOT EXISTS clipboard_usage (
          id TEXT PRIMARY KEY,
          clipboard_item_id TEXT NOT NULL UNIQUE,
          copy_count INTEGER NOT NULL DEFAULT 0,
          last_copied_at TEXT NOT NULL,
          FOREIGN KEY (clipboard_item_id) REFERENCES clipboard_items(id) ON DELETE CASCADE
        );
      `);

      db.run(`
        CREATE INDEX IF NOT EXISTS idx_clipboard_items_pinned
          ON clipboard_items(is_pinned);
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_clipboard_usage_copy_count
          ON clipboard_usage(copy_count);
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_clipboard_usage_last_copied
          ON clipboard_usage(last_copied_at);
      `);
    },
  },
  {
    version: 3,
    name: "create-markdown-documents",
    up(db) {
      db.run(`
        CREATE TABLE IF NOT EXISTS markdown_documents (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          content TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_markdown_documents_updated
          ON markdown_documents(updated_at);
      `);
    },
  },
  {
    version: 4,
    name: "create-ai-conversations",
    up(db) {
      db.run(`
        CREATE TABLE IF NOT EXISTS ai_conversations (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);

      db.run(`
        CREATE TABLE IF NOT EXISTS ai_messages (
          id TEXT PRIMARY KEY,
          conversation_id TEXT NOT NULL,
          role TEXT NOT NULL
            CHECK (role IN ('user', 'assistant', 'system')),
          content TEXT NOT NULL,
          created_at TEXT NOT NULL,
          FOREIGN KEY (conversation_id) REFERENCES ai_conversations(id) ON DELETE CASCADE
        );
      `);

      db.run(`
        CREATE INDEX IF NOT EXISTS idx_ai_conversations_updated
          ON ai_conversations(updated_at);
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_ai_messages_conversation
          ON ai_messages(conversation_id);
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_ai_messages_created
          ON ai_messages(created_at);
      `);
    },
  },
  {
    version: 5,
    name: "add-ai-message-images",
    up(db) {
      db.run(`
        ALTER TABLE ai_messages ADD COLUMN image_path TEXT;
      `);
      db.run(`
        ALTER TABLE ai_messages ADD COLUMN image_mime TEXT;
      `);
    },
  },
  {
    version: 6,
    name: "create-form-analyses",
    up(db) {
      db.run(`
        CREATE TABLE IF NOT EXISTS form_analyses (
          id TEXT PRIMARY KEY,
          url TEXT NOT NULL,
          final_url TEXT,
          title TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL
            CHECK (status IN ('completed', 'failed')),
          error_code TEXT,
          error_message TEXT,
          fields TEXT NOT NULL DEFAULT '[]',
          forms TEXT NOT NULL DEFAULT '[]',
          warnings TEXT NOT NULL DEFAULT '[]',
          field_count INTEGER NOT NULL DEFAULT 0,
          duration_ms INTEGER,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_form_analyses_created
          ON form_analyses(created_at);
      `);
    },
  },
  {
    version: 7,
    name: "create-web-audits",
    up(db) {
      db.run(`
        CREATE TABLE IF NOT EXISTS web_audits (
          id TEXT PRIMARY KEY,
          url TEXT NOT NULL,
          final_url TEXT,
          title TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL
            CHECK (status IN ('completed', 'failed')),
          error_code TEXT,
          error_message TEXT,
          overall_score INTEGER,
          critical_count INTEGER NOT NULL DEFAULT 0,
          warning_count INTEGER NOT NULL DEFAULT 0,
          report TEXT,
          duration_ms INTEGER,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_web_audits_created
          ON web_audits(created_at);
      `);
    },
  },
  {
    version: 8,
    name: "create-quiz-system",
    up(db) {
      db.run(`
        CREATE TABLE IF NOT EXISTS quizzes (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          topic TEXT NOT NULL,
          difficulty TEXT NOT NULL
            CHECK (difficulty IN ('easy', 'medium', 'hard', 'expert')),
          question_types TEXT NOT NULL DEFAULT '[]',
          question_count INTEGER NOT NULL,
          time_mode TEXT NOT NULL
            CHECK (time_mode IN ('none', 'total', 'per_question')),
          total_seconds INTEGER,
          per_question_seconds INTEGER,
          focus TEXT NOT NULL DEFAULT '',
          model TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
      `);
      db.run(`
        CREATE TABLE IF NOT EXISTS quiz_questions (
          id TEXT PRIMARY KEY,
          quiz_id TEXT NOT NULL,
          position INTEGER NOT NULL,
          type TEXT NOT NULL
            CHECK (type IN ('single_choice', 'multiple_choice', 'true_false', 'coding')),
          question TEXT NOT NULL,
          code TEXT,
          options TEXT NOT NULL,
          correct_answers TEXT NOT NULL,
          explanation TEXT NOT NULL DEFAULT '',
          concept TEXT NOT NULL DEFAULT '',
          difficulty TEXT NOT NULL,
          estimated_seconds INTEGER NOT NULL,
          FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
        );
      `);
      db.run(`
        CREATE TABLE IF NOT EXISTS quiz_attempts (
          id TEXT PRIMARY KEY,
          quiz_id TEXT NOT NULL,
          status TEXT NOT NULL
            CHECK (status IN ('in_progress', 'completed')),
          time_mode TEXT NOT NULL
            CHECK (time_mode IN ('none', 'total', 'per_question')),
          total_seconds INTEGER,
          per_question_seconds INTEGER,
          started_at INTEGER NOT NULL,
          deadline_at INTEGER,
          current_index INTEGER NOT NULL DEFAULT 0,
          active_since INTEGER,
          submitted_at INTEGER,
          submit_reason TEXT
            CHECK (submit_reason IS NULL OR submit_reason IN ('manual', 'timeout')),
          score INTEGER,
          total INTEGER,
          correct_count INTEGER,
          wrong_count INTEGER,
          skipped_count INTEGER,
          accuracy INTEGER,
          time_used_ms INTEGER,
          time_remaining_ms INTEGER,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
        );
      `);
      db.run(`
        CREATE TABLE IF NOT EXISTS quiz_answers (
          attempt_id TEXT NOT NULL,
          question_id TEXT NOT NULL,
          position INTEGER NOT NULL,
          selected TEXT NOT NULL DEFAULT '[]',
          marked INTEGER NOT NULL DEFAULT 0,
          is_correct INTEGER,
          time_spent_ms INTEGER NOT NULL DEFAULT 0,
          started_at INTEGER,
          ended_at INTEGER,
          locked INTEGER NOT NULL DEFAULT 0,
          PRIMARY KEY (attempt_id, question_id),
          FOREIGN KEY (attempt_id) REFERENCES quiz_attempts(id) ON DELETE CASCADE,
          FOREIGN KEY (question_id) REFERENCES quiz_questions(id) ON DELETE CASCADE
        );
      `);
      db.run(`
        CREATE TABLE IF NOT EXISTS quiz_performance (
          attempt_id TEXT PRIMARY KEY,
          analysis TEXT NOT NULL,
          model TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          FOREIGN KEY (attempt_id) REFERENCES quiz_attempts(id) ON DELETE CASCADE
        );
      `);
      db.run(`
        CREATE TABLE IF NOT EXISTS ai_configuration (
          id TEXT PRIMARY KEY,
          provider TEXT NOT NULL DEFAULT 'ollama'
            CHECK (provider IN ('ollama')),
          base_url TEXT NOT NULL,
          model TEXT NOT NULL DEFAULT '',
          temperature REAL NOT NULL DEFAULT 0.4,
          updated_at TEXT NOT NULL
        );
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_quiz_questions_quiz
          ON quiz_questions(quiz_id, position);
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_quiz_attempts_status
          ON quiz_attempts(status);
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_quiz_attempts_quiz
          ON quiz_attempts(quiz_id);
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_quiz_answers_attempt
          ON quiz_answers(attempt_id, position);
      `);
    },
  },
  {
    version: 9,
    name: "project-based-todos",
    up(db) {
      // Existing flat todos are discarded by design; other modules are untouched.
      db.run("DROP TABLE IF EXISTS todos;");

      db.run(`
        CREATE TABLE IF NOT EXISTS projects (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL
        );
      `);

      db.run(`
        CREATE TABLE IF NOT EXISTS task_lists (
          id TEXT PRIMARY KEY,
          projectId TEXT NOT NULL,
          name TEXT NOT NULL,
          position INTEGER NOT NULL DEFAULT 0,
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL,
          FOREIGN KEY (projectId) REFERENCES projects(id) ON DELETE CASCADE
        );
      `);

      db.run(`
        CREATE TABLE todos (
          id TEXT PRIMARY KEY,
          listId TEXT NOT NULL,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          completed INTEGER NOT NULL DEFAULT 0,
          priority TEXT NOT NULL DEFAULT 'medium'
            CHECK (priority IN ('low', 'medium', 'high')),
          dueDate TEXT,
          tags TEXT NOT NULL DEFAULT '[]',
          createdAt TEXT NOT NULL,
          updatedAt TEXT NOT NULL,
          FOREIGN KEY (listId) REFERENCES task_lists(id) ON DELETE CASCADE
        );
      `);

      db.run(`
        CREATE INDEX IF NOT EXISTS idx_task_lists_project
          ON task_lists(projectId, position);
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_todos_listId ON todos(listId);
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_todos_completed ON todos(completed);
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_todos_priority ON todos(priority);
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_todos_dueDate ON todos(dueDate);
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_todos_createdAt ON todos(createdAt);
      `);

      const now = new Date().toISOString();
      const projectId = "00000000-0000-4000-8000-000000000001";
      const listId = "00000000-0000-4000-8000-000000000002";

      db.run(
        `INSERT INTO projects (id, name, description, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?)`,
        [projectId, "Inbox", "Default project for quick tasks", now, now]
      );
      db.run(
        `INSERT INTO task_lists (id, projectId, name, position, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [listId, projectId, "General", 0, now, now]
      );
    },
  },
  {
    version: 10,
    name: "project-deadlines",
    up(db) {
      const columns = db.exec("PRAGMA table_info(projects)")[0]?.values?.map(
        (row) => row[1]
      ) ?? [];
      if (!columns.includes("deadline")) {
        db.run(`ALTER TABLE projects ADD COLUMN deadline TEXT;`);
      }
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_projects_deadline ON projects(deadline);
      `);
    },
  },
  {
    version: 11,
    name: "project-start-dates",
    up(db) {
      const columns = db.exec("PRAGMA table_info(projects)")[0]?.values?.map(
        (row) => row[1]
      ) ?? [];
      if (!columns.includes("startDate")) {
        db.run(`ALTER TABLE projects ADD COLUMN startDate TEXT;`);
      }
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_projects_startDate ON projects(startDate);
      `);
    },
  },
  {
    version: 12,
    name: "task-list-dates",
    up(db) {
      const columns = db.exec("PRAGMA table_info(task_lists)")[0]?.values?.map(
        (row) => row[1]
      ) ?? [];
      if (!columns.includes("startDate")) {
        db.run(`ALTER TABLE task_lists ADD COLUMN startDate TEXT;`);
      }
      if (!columns.includes("deadline")) {
        db.run(`ALTER TABLE task_lists ADD COLUMN deadline TEXT;`);
      }
    },
  },
  {
    version: 13,
    name: "task-list-descriptions",
    up(db) {
      const columns = db.exec("PRAGMA table_info(task_lists)")[0]?.values?.map(
        (row) => row[1]
      ) ?? [];
      if (!columns.includes("description")) {
        db.run(`ALTER TABLE task_lists ADD COLUMN description TEXT NOT NULL DEFAULT '';`);
      }
    },
  },
  {
    version: 14,
    name: "task-list-status",
    up(db) {
      const columns = db.exec("PRAGMA table_info(task_lists)")[0]?.values?.map(
        (row) => row[1]
      ) ?? [];
      if (!columns.includes("status")) {
        db.run(`
          ALTER TABLE task_lists
          ADD COLUMN status TEXT NOT NULL DEFAULT 'not_started'
          CHECK (status IN ('not_started', 'running', 'on_hold', 'completed'));
        `);
      }
    },
  },
  {
    version: 15,
    name: "create-malware-scanner",
    up(db) {
      db.run(`
        CREATE TABLE IF NOT EXISTS scan_jobs (
          id TEXT PRIMARY KEY,
          target_label TEXT NOT NULL,
          targets_json TEXT NOT NULL DEFAULT '[]',
          status TEXT NOT NULL
            CHECK (status IN ('completed', 'failed')),
          error_code TEXT,
          error_message TEXT,
          total_files INTEGER NOT NULL DEFAULT 0,
          clean_count INTEGER NOT NULL DEFAULT 0,
          suspicious_count INTEGER NOT NULL DEFAULT 0,
          threat_count INTEGER NOT NULL DEFAULT 0,
          report_json TEXT,
          duration_ms INTEGER,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_scan_jobs_created
          ON scan_jobs(created_at);
      `);
      db.run(`
        CREATE TABLE IF NOT EXISTS quarantine_items (
          id TEXT PRIMARY KEY,
          scan_id TEXT,
          original_path TEXT NOT NULL,
          stored_name TEXT NOT NULL UNIQUE,
          sha256 TEXT,
          size INTEGER,
          verdict TEXT NOT NULL,
          severity TEXT,
          detections_json TEXT NOT NULL DEFAULT '[]',
          quarantined_at TEXT NOT NULL,
          FOREIGN KEY (scan_id) REFERENCES scan_jobs(id) ON DELETE SET NULL
        );
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_quarantine_items_created
          ON quarantine_items(quarantined_at);
      `);
    },
  },
  {
    version: 16,
    name: "replace-form-assistant-with-web-scanner",
    up(db) {
      // Form Assistant removed; drop its history table. Other modules untouched.
      db.run("DROP TABLE IF EXISTS form_analyses;");
      db.run(`
        CREATE TABLE IF NOT EXISTS web_scans (
          id TEXT PRIMARY KEY,
          url TEXT NOT NULL,
          final_url TEXT,
          domain TEXT NOT NULL DEFAULT '',
          status TEXT NOT NULL
            CHECK (status IN ('completed', 'failed')),
          error_code TEXT,
          error_message TEXT,
          overall_score INTEGER,
          critical_count INTEGER NOT NULL DEFAULT 0,
          high_count INTEGER NOT NULL DEFAULT 0,
          report_json TEXT,
          duration_ms INTEGER,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_web_scans_created
          ON web_scans(created_at);
      `);
    },
  },
  {
    version: 17,
    name: "create-traceroute-history",
    up(db) {
      db.run(`
        CREATE TABLE IF NOT EXISTS traceroute_runs (
          id TEXT PRIMARY KEY,
          target TEXT NOT NULL,
          destination TEXT,
          resolved_ip TEXT,
          status TEXT NOT NULL
            CHECK (status IN ('completed', 'failed')),
          error_code TEXT,
          error_message TEXT,
          outcome TEXT,
          reached INTEGER NOT NULL DEFAULT 0,
          total_hops INTEGER NOT NULL DEFAULT 0,
          result_json TEXT,
          duration_ms INTEGER,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_traceroute_runs_created
          ON traceroute_runs(created_at);
      `);
    },
  },
  {
    version: 18,
    name: "create-seo-toolkit-history",
    up(db) {
      db.run(`
        CREATE TABLE IF NOT EXISTS seo_toolkit_runs (
          id TEXT PRIMARY KEY,
          url TEXT NOT NULL,
          title TEXT NOT NULL DEFAULT '',
          kind TEXT NOT NULL DEFAULT 'sitemap',
          status TEXT NOT NULL
            CHECK (status IN ('completed', 'failed')),
          error_code TEXT,
          error_message TEXT,
          overall_score INTEGER,
          critical_count INTEGER NOT NULL DEFAULT 0,
          warning_count INTEGER NOT NULL DEFAULT 0,
          report TEXT,
          duration_ms INTEGER,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_seo_toolkit_runs_created
          ON seo_toolkit_runs(created_at);
      `);
    },
  },
  {
    version: 19,
    name: "project-activities",
    up(db) {
      // taskListId has no foreign key so history outlives a deleted list.
      db.run(`
        CREATE TABLE IF NOT EXISTS project_activities (
          id TEXT PRIMARY KEY,
          projectId TEXT NOT NULL,
          taskListId TEXT,
          taskListName TEXT NOT NULL,
          activityType TEXT NOT NULL
            CHECK (activityType IN ('list_created', 'list_status_changed', 'list_updated', 'list_deleted')),
          oldValue TEXT,
          newValue TEXT,
          description TEXT NOT NULL DEFAULT '',
          createdAt TEXT NOT NULL,
          FOREIGN KEY (projectId) REFERENCES projects(id) ON DELETE CASCADE
        );
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_project_activities_project
          ON project_activities(projectId, createdAt);
      `);
    },
  },
  {
    version: 20,
    name: "project-resource-links",
    up(db) {
      const columns = db.exec("PRAGMA table_info(projects)")[0]?.values?.map(
        (row) => row[1]
      ) ?? [];
      if (!columns.includes("resourceLinks")) {
        db.run(`ALTER TABLE projects ADD COLUMN resourceLinks TEXT NOT NULL DEFAULT '[]';`);
      }
    },
  },
  {
    version: 21,
    name: "todo-additional",
    up(db) {
      const columns = db.exec("PRAGMA table_info(todos)")[0]?.values?.map(
        (row) => row[1]
      ) ?? [];
      if (!columns.includes("additional")) {
        db.run(`ALTER TABLE todos ADD COLUMN additional INTEGER NOT NULL DEFAULT 0;`);
      }
    },
  },
  {
    version: 22,
    name: "ai-provider-registry",
    up(db) {
      db.run(`
        CREATE TABLE IF NOT EXISTS ai_providers (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL UNIQUE COLLATE NOCASE,
          type TEXT NOT NULL CHECK (type IN
            ('ollama', 'lmstudio', 'custom_local', 'openai', 'anthropic', 'gemini', 'openrouter', 'custom_cloud')),
          base_url TEXT NOT NULL,
          enabled INTEGER NOT NULL DEFAULT 1,
          config TEXT NOT NULL DEFAULT '{}',
          status TEXT NOT NULL DEFAULT 'unknown' CHECK (status IN ('unknown', 'connected', 'error')),
          status_message TEXT NOT NULL DEFAULT '',
          checked_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
      db.run(`
        CREATE TABLE IF NOT EXISTS ai_models (
          id TEXT PRIMARY KEY,
          provider_id TEXT NOT NULL,
          model_id TEXT NOT NULL,
          display_name TEXT NOT NULL,
          capabilities TEXT NOT NULL DEFAULT '["text"]',
          enabled INTEGER NOT NULL DEFAULT 1,
          context_window INTEGER,
          metadata TEXT NOT NULL DEFAULT '{}',
          availability TEXT NOT NULL DEFAULT 'unknown' CHECK (availability IN ('unknown', 'available', 'unavailable')),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE (provider_id, model_id),
          FOREIGN KEY (provider_id) REFERENCES ai_providers(id) ON DELETE CASCADE
        );
      `);
      db.run(`
        CREATE TABLE IF NOT EXISTS ai_purpose_assignments (
          purpose TEXT PRIMARY KEY,
          primary_model_id TEXT,
          fallback_model_id TEXT,
          enabled INTEGER NOT NULL DEFAULT 1,
          updated_at TEXT NOT NULL,
          CHECK (fallback_model_id IS NULL OR fallback_model_id <> primary_model_id),
          FOREIGN KEY (primary_model_id) REFERENCES ai_models(id) ON DELETE SET NULL,
          FOREIGN KEY (fallback_model_id) REFERENCES ai_models(id) ON DELETE SET NULL
        );
      `);
      db.run(`
        CREATE TABLE IF NOT EXISTS ai_preferences (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          auto_fallback INTEGER NOT NULL DEFAULT 1,
          timeout_seconds INTEGER NOT NULL DEFAULT 240,
          retry_attempts INTEGER NOT NULL DEFAULT 1,
          streaming INTEGER NOT NULL DEFAULT 1,
          persist_conversations INTEGER NOT NULL DEFAULT 1,
          error_handling TEXT NOT NULL DEFAULT 'detailed' CHECK (error_handling IN ('detailed', 'concise')),
          updated_at TEXT NOT NULL
        );
      `);
      // Labels are copied so usage history survives deleting a model.
      db.run(`
        CREATE TABLE IF NOT EXISTS ai_usage (
          id TEXT PRIMARY KEY,
          purpose TEXT NOT NULL,
          provider_name TEXT NOT NULL,
          model_name TEXT NOT NULL,
          success INTEGER NOT NULL,
          error_code TEXT,
          duration_ms INTEGER NOT NULL,
          input_tokens INTEGER,
          output_tokens INTEGER,
          cost_usd REAL,
          fallback_from TEXT,
          fallback_reason TEXT,
          created_at TEXT NOT NULL
        );
      `);
      db.run(`CREATE INDEX IF NOT EXISTS idx_ai_usage_created ON ai_usage(created_at);`);
      db.run(`ALTER TABLE ai_conversations ADD COLUMN temporary INTEGER NOT NULL DEFAULT 0;`);

      const now = new Date().toISOString();
      const addProvider = (name, url) => {
        const id = crypto.randomUUID();
        db.run(
          `INSERT INTO ai_providers (id, name, type, base_url, created_at, updated_at) VALUES (?, ?, 'ollama', ?, ?, ?)`,
          [id, name, url, now, now]
        );
        return id;
      };
      const addModel = (providerId, modelId, displayName, capabilities) => {
        const id = crypto.randomUUID();
        db.run(
          `INSERT INTO ai_models (id, provider_id, model_id, display_name, capabilities, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [id, providerId, modelId, displayName, JSON.stringify(capabilities), now, now]
        );
        return id;
      };

      const ollama = addProvider("Ollama", "http://localhost:11434");
      const seeded = new Map([
        ["llama3.2", addModel(ollama, "llama3.2", "Llama 3.2", ["text"])],
        ["qwen2.5vl", addModel(ollama, "qwen2.5vl", "Qwen 2.5 VL", ["text", "vision"])],
      ]);

      let quizModel = null;
      const legacy = db.exec("SELECT base_url, model FROM ai_configuration WHERE id = 'quiz'")[0]?.values?.[0];
      if (legacy) {
        const [url, model] = legacy.map((value) => String(value ?? "").trim());
        const sameServer = !url || /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]):11434\/?$/.test(url);
        const providerId = sameServer ? ollama : addProvider("Ollama (Quiz)", url);
        if (model) {
          quizModel = (sameServer && seeded.get(model.replace(/:latest$/, ""))) || addModel(providerId, model, model, ["text"]);
        }
      }

      const purposes = [
        ["assistant", seeded.get("llama3.2"), 1],
        ["quiz", quizModel, 1],
        ["vision", seeded.get("qwen2.5vl"), 1],
        ["coding", null, 0],
        ["summarization", null, 0],
        ["translation", null, 0],
      ];
      for (const [purpose, modelId, enabled] of purposes) {
        db.run(
          `INSERT INTO ai_purpose_assignments (purpose, primary_model_id, enabled, updated_at) VALUES (?, ?, ?, ?)`,
          [purpose, modelId, enabled, now]
        );
      }
      db.run(`INSERT INTO ai_preferences (id, updated_at) VALUES (1, ?)`, [now]);
    },
  },
  {
    version: 23,
    name: "ai-usage-conversation",
    up(db) {
      const columns = db.exec("PRAGMA table_info(ai_usage)")[0]?.values ?? [];
      if (!columns.some((column) => column[1] === "conversation_id")) {
        db.run(`ALTER TABLE ai_usage ADD COLUMN conversation_id TEXT;`);
      }
      db.run(`CREATE INDEX IF NOT EXISTS idx_ai_usage_conversation ON ai_usage(conversation_id);`);
    },
  },
  {
    version: 24,
    name: "ai-chat-activities",
    up(db) {
      db.run(`
        CREATE TABLE IF NOT EXISTS ai_activities (
          id TEXT PRIMARY KEY,
          conversation_id TEXT NOT NULL,
          activity_type TEXT NOT NULL
            CHECK (activity_type IN (
              'chat_created', 'message_sent', 'image_sent', 'reply_received',
              'request_failed', 'retry', 'model_changed', 'mode_changed'
            )),
          old_value TEXT,
          new_value TEXT,
          description TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL
        );
      `);
      db.run(`
        CREATE INDEX IF NOT EXISTS idx_ai_activities_conversation
          ON ai_activities(conversation_id, created_at);
      `);
    },
  },
];

/**
 * @param {import('sql.js').Database} db
 */
export function runMigrations(db) {
  db.run(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      appliedAt TEXT NOT NULL
    );
  `);

  const applied = new Set();
  const result = db.exec("SELECT version FROM schema_migrations");
  if (result[0]) {
    for (const row of result[0].values) {
      applied.add(row[0]);
    }
  }

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) {
      continue;
    }
    db.run("BEGIN");
    try {
      migration.up(db);
      db.run(
        "INSERT INTO schema_migrations (version, name, appliedAt) VALUES (?, ?, ?)",
        [migration.version, migration.name, new Date().toISOString()]
      );
      db.run("COMMIT");
    } catch (error) {
      db.run("ROLLBACK");
      console.error(`[migrations] failed: ${migration.name}`, error);
      throw error;
    }
  }
}
