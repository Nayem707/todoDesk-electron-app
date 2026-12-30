import { ipcMain } from "electron";
import * as todoRepository from "../database/todoRepository.js";
import * as projectRepository from "../database/projectRepository.js";
import { getProjectActivities } from "../database/projectActivityRepository.js";
import * as settingsRepository from "../database/settingsRepository.js";
import * as clipboardRepository from "../database/clipboardRepository.js";
import * as markdownRepository from "../database/markdownRepository.js";
import * as aiService from "../ai/aiService.js";
import * as aiConfig from "../ai/aiConfigService.js";
import { testModel } from "../ai/aiRouter.js";
import * as webAuditService from "../webAudit/webAuditService.js";
import * as tracerouteService from "../traceroute/tracerouteService.js";
import * as quizService from "../quiz/quizService.js";
import * as scannerService from "../scanner/scannerService.js";
import * as webScannerService from "../webScanner/webScannerService.js";
import * as bgRemoveService from "../bgRemove/bgRemoveService.js";
import * as seoToolkitService from "../seoToolkit/seoToolkitService.js";
import { getSession, patchSession } from "../sessionStore.js";
import { writeClipboardInternal } from "../clipboardWatcher.js";
import { ipcFailure, toIpcError, unauthorizedFailure } from "./ipcError.js";

function handle(channel, handler) {
  ipcMain.handle(channel, async (_event, ...args) => {
    try {
      const data = await handler(...args);
      return { ok: true, data };
    } catch (error) {
      console.error(`[IPC ${channel}]`, error);
      return ipcFailure(error);
    }
  });
}

function aiGenerationFailure(error) {
  return {
    ok: true,
    data: {
      failed: true,
      error: toIpcError(error, "The AI request failed. Try again.").message,
      conversationId: error.conversationId,
      messages: error.messages ?? [],
    },
  };
}

export function registerIpcHandlers(getMainWindow) {
  handle("projects:getAll", () => projectRepository.getAllProjects());
  handle("projects:getById", (id) => {
    const project = projectRepository.getProjectById(id);
    if (!project) {
      throw new Error("Project not found.");
    }
    return project;
  });
  handle("projects:create", (input) => projectRepository.createProject(input));
  handle("projects:update", (id, input) => projectRepository.updateProject(id, input));
  handle("projects:delete", (id) => projectRepository.deleteProject(id));
  handle("projects:getActivities", (id) => getProjectActivities(id));

  handle("taskLists:getByProject", (projectId) =>
    projectRepository.getListsByProject(projectId)
  );
  handle("taskLists:getById", (id) => {
    const list = projectRepository.getListById(id);
    if (!list) {
      throw new Error("Task list not found.");
    }
    return list;
  });
  handle("taskLists:create", (projectId, input) =>
    projectRepository.createTaskList(projectId, input)
  );
  handle("taskLists:update", (id, input) =>
    projectRepository.updateTaskList(id, input)
  );
  handle("taskLists:delete", (id) => projectRepository.deleteTaskList(id));

  handle("todos:getAll", () => todoRepository.getAllTodos());
  handle("todos:getByList", (listId) => todoRepository.getTodosByListId(listId));
  handle("todos:getById", (id) => {
    const todo = todoRepository.getTodoById(id);
    if (!todo) {
      throw new Error("Todo not found.");
    }
    return todo;
  });
  handle("todos:create", (input) => todoRepository.createTodo(input));
  handle("todos:update", (id, input) => todoRepository.updateTodo(id, input));
  handle("todos:delete", (id) => todoRepository.deleteTodo(id));
  handle("todos:toggle", (id) => todoRepository.toggleTodo(id));
  handle("todos:clearCompleted", () => todoRepository.clearCompletedTodos());
  handle("todos:clearAll", () => todoRepository.clearAllTodos());
  handle("todos:getStats", () => todoRepository.getTodoStats());
  handle("todos:getStatsByList", (listId) =>
    todoRepository.getTodoStatsByListId(listId)
  );

  handle("settings:get", () => settingsRepository.getSettings());
  handle("settings:update", (patch) => settingsRepository.updateSettings(patch));

  handle("session:get", () => getSession());
  handle("session:patch", (patch) => patchSession(patch));

  handle("clipboard:getAll", () => clipboardRepository.getClipboardSummaries());
  handle("clipboard:search", (query) => {
    if (query != null && typeof query !== "string") {
      throw new Error("Invalid clipboard search.");
    }
    if (typeof query === "string" && query.length > 500) {
      throw new Error("Invalid clipboard search.");
    }
    return clipboardRepository.searchClipboardSummaries(query ?? "");
  });
  handle("clipboard:getById", (id) => {
    const item = clipboardRepository.getClipboardItemById(id);
    if (!item) {
      throw new Error("Clipboard item not found.");
    }
    return item;
  });
  handle("clipboard:copyAgain", (id) => {
    const existing = clipboardRepository.getClipboardItemById(id);
    if (!existing) {
      throw new Error("Clipboard item not found.");
    }
    writeClipboardInternal(existing.content);
    const result = clipboardRepository.copyClipboardItemAgain(id);
    if (result.removedIds.length > 0) {
      getMainWindow()?.webContents.send("clipboard:changed", result);
    }
    return result.item;
  });
  handle("clipboard:delete", (id) => clipboardRepository.deleteClipboardItem(id));
  handle("clipboard:togglePin", (id) => {
    const result = clipboardRepository.toggleClipboardPin(id);
    if (!result.item) {
      throw new Error("Clipboard item not found.");
    }
    if (result.removedIds.length > 0) {
      getMainWindow()?.webContents.send("clipboard:changed", {
        item: result.item,
        removedIds: result.removedIds,
      });
    }
    return result.item;
  });

  handle("markdown:getAll", () => markdownRepository.getMarkdownSummaries());
  handle("markdown:getById", (id) => {
    const document = markdownRepository.getMarkdownDocumentById(id);
    if (!document) {
      throw new Error("Markdown document not found.");
    }
    return document;
  });
  handle("markdown:save", (input) => markdownRepository.saveMarkdownDocument(input));
  handle("markdown:delete", (id) => markdownRepository.deleteMarkdownDocument(id));

  handle("ai:status", (purpose, fresh) => aiService.getAiStatus(purpose, fresh));
  handle("ai:getConversations", () => aiService.listConversations());
  handle("ai:createConversation", () => aiService.createConversation());
  handle("ai:getConversation", (id) => aiService.getConversation(id));
  handle("ai:getSessionStats", (id, purpose) => aiService.getSessionStats(id, purpose));
  handle("ai:recordActivity", (id, entry) => aiService.recordClientActivity(id, entry));
  handle("ai:deleteConversation", (id) => aiService.deleteConversation(id));
  handle("ai:getDraft", () => aiService.getChatDraft());
  handle("ai:saveDraft", (content) => aiService.saveChatDraft(content));
  handle("ai:visionStatus", (fresh) => aiService.getVisionStatus(fresh));

  ipcMain.handle("ai:sendMessage", async (event, conversationId, content, purpose, auto) => {
    try {
      const data = await aiService.sendMessage(conversationId, content, {
        purpose,
        auto,
        emit: (payload) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send("ai:stream", payload);
          }
        },
      });
      return { ok: true, data };
    } catch (error) {
      if (error && error.code === "AI_GENERATION_FAILED") {
        return aiGenerationFailure(error);
      }
      console.error("[IPC ai:sendMessage]", error);
      return ipcFailure(error);
    }
  });

  ipcMain.handle("ai:sendImageMessage", async (event, conversationId, content, image, auto) => {
    try {
      const data = await aiService.sendImageMessage(conversationId, content, image, {
        auto,
        emit: (payload) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send("ai:stream", payload);
          }
        },
      });
      return { ok: true, data };
    } catch (error) {
      if (error && error.code === "AI_GENERATION_FAILED") {
        return aiGenerationFailure(error);
      }
      console.error("[IPC ai:sendImageMessage]", error);
      return ipcFailure(error);
    }
  });

  ipcMain.handle("ai:retry", async (event, conversationId, purpose, auto) => {
    try {
      const data = await aiService.retryAssistant(conversationId, {
        purpose,
        auto,
        emit: (payload) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send("ai:stream", payload);
          }
        },
      });
      return { ok: true, data };
    } catch (error) {
      if (error && error.code === "AI_GENERATION_FAILED") {
        return aiGenerationFailure(error);
      }
      console.error("[IPC ai:retry]", error);
      return ipcFailure(error);
    }
  });

  const handleTrusted = createTrustedHandler(getMainWindow);
  registerAiConfigHandlers(handleTrusted);
  registerWebScannerHandlers(handleTrusted);
  registerWebAuditHandlers(handleTrusted);
  registerTracerouteHandlers(handleTrusted);
  registerQuizHandlers(handleTrusted);
  registerScannerHandlers(handleTrusted, getMainWindow);
  registerBgRemoveHandlers(handleTrusted, getMainWindow);
  registerSeoToolkitHandlers(handleTrusted);
}

/** Handlers that drive a real browser only accept requests from the app's own window. */
function createTrustedHandler(getMainWindow) {
  const fromMainWindow = (event) => event.sender === getMainWindow()?.webContents;

  return (channel, handler) => {
    ipcMain.handle(channel, async (event, ...args) => {
      if (!fromMainWindow(event)) {
        return unauthorizedFailure();
      }
      try {
        return { ok: true, data: await handler(event, ...args) };
      } catch (error) {
        console.error(`[IPC ${channel}]`, error);
        return ipcFailure(error);
      }
    });
  };
}

function registerAiConfigHandlers(handleTrusted) {
  handleTrusted("aiConfig:get", () => aiConfig.getSnapshot());
  handleTrusted("aiConfig:saveProvider", (_event, input) => aiConfig.saveProvider(input));
  handleTrusted("aiConfig:deleteProvider", (_event, id) => aiConfig.deleteProvider(id));
  handleTrusted("aiConfig:testProvider", (_event, id) => aiConfig.testProvider(id));
  handleTrusted("aiConfig:previewModels", (_event, input) => aiConfig.previewModels(input));
  handleTrusted("aiConfig:discoverModels", (_event, id) => aiConfig.discoverModels(id));
  handleTrusted("aiConfig:addDiscovered", (_event, id, modelIds) => aiConfig.addDiscoveredModels(id, modelIds));
  handleTrusted("aiConfig:saveModel", (_event, input) => aiConfig.saveModel(input));
  handleTrusted("aiConfig:deleteModel", (_event, id) => aiConfig.deleteModel(id));
  handleTrusted("aiConfig:testModel", (_event, id) => testModel(id));
  handleTrusted("aiConfig:saveAssignment", (_event, purpose, input) => aiConfig.saveAssignment(purpose, input));
  handleTrusted("aiConfig:savePreferences", (_event, input) => aiConfig.savePreferences(input));
  handleTrusted("aiConfig:getUsage", () => aiConfig.getUsage());
  handleTrusted("aiConfig:clearUsage", () => aiConfig.clearUsage());
}

function isValidRequestId(requestId) {
  return typeof requestId === "string" && requestId.length > 0 && requestId.length <= 100;
}

function registerWebAuditHandlers(handleTrusted) {
  handleTrusted("webAudit:getHistory", () => webAuditService.listAudits());
  handleTrusted("webAudit:get", (_event, id) => webAuditService.getAudit(id));
  handleTrusted("webAudit:delete", (_event, id) => webAuditService.deleteAudit(id));
  handleTrusted("webAudit:cancel", (_event, requestId) =>
    webAuditService.cancelAudit(typeof requestId === "string" ? requestId : null)
  );
  handleTrusted("webAudit:start", (event, url, requestId) => {
    if (!isValidRequestId(requestId)) {
      throw new Error("Invalid request.");
    }
    return webAuditService.startAudit(url, {
      requestId,
      emit: (payload) => {
        if (!event.sender.isDestroyed()) {
          event.sender.send("webAudit:progress", payload);
        }
      },
    });
  });
}

function registerTracerouteHandlers(handleTrusted) {
  handleTrusted("traceroute:getHistory", () => tracerouteService.listTraces());
  handleTrusted("traceroute:get", (_event, id) => tracerouteService.getTrace(id));
  handleTrusted("traceroute:delete", (_event, id) => tracerouteService.deleteTrace(id));
  handleTrusted("traceroute:cancel", (_event, requestId) =>
    tracerouteService.cancelTrace(typeof requestId === "string" ? requestId : null)
  );
  handleTrusted("traceroute:start", async (event, target, requestId) => {
    if (!isValidRequestId(requestId)) {
      throw new Error("Invalid request.");
    }
    const cancelOnClose = () => tracerouteService.cancelTrace(requestId);
    event.sender.once("destroyed", cancelOnClose);
    try {
      return await tracerouteService.startTrace(target, {
        requestId,
        emit: (payload) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send("traceroute:progress", payload);
          }
        },
      });
    } finally {
      if (!event.sender.isDestroyed()) {
        event.sender.removeListener("destroyed", cancelOnClose);
      }
    }
  });
}

function registerQuizHandlers(handleTrusted) {
  handleTrusted("quizAi:getConfig", () => quizService.getAiConfig());
  handleTrusted("quizAi:saveConfig", (_event, patch) => quizService.saveAiConfig(patch));
  handleTrusted("quizAi:getModels", (_event, baseUrl) => quizService.getModels(baseUrl));
  handleTrusted("quizAi:checkConnection", (_event, input) => quizService.checkConnection(input));
  handleTrusted("quizAi:analyzePerformance", (_event, attemptId, force) =>
    quizService.analyzePerformance(attemptId, { force: force === true })
  );

  handleTrusted("quiz:generate", async (event, config, requestId) => {
    if (!isValidRequestId(requestId)) {
      throw new Error("Invalid request.");
    }
    const cancelOnClose = () => quizService.cancelGeneration(requestId);
    event.sender.once("destroyed", cancelOnClose);
    try {
      return await quizService.generateQuiz(config, {
        requestId,
        emit: (payload) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send("quiz:generateProgress", payload);
          }
        },
      });
    } finally {
      if (!event.sender.isDestroyed()) {
        event.sender.removeListener("destroyed", cancelOnClose);
      }
    }
  });
  handleTrusted("quiz:cancelGenerate", (_event, requestId) =>
    quizService.cancelGeneration(typeof requestId === "string" ? requestId : null)
  );
  handleTrusted("quiz:list", () => quizService.listQuizzes());
  handleTrusted("quiz:delete", (_event, quizId) => quizService.deleteQuiz(quizId));
  handleTrusted("quiz:start", (_event, quizId, options) => quizService.startQuiz(quizId, options));
  handleTrusted("quiz:getActive", () => quizService.getActiveAttempt());
  handleTrusted("quiz:getById", (_event, attemptId) => quizService.getAttempt(attemptId));
  handleTrusted("quiz:saveAnswer", (_event, attemptId, questionId, input) =>
    quizService.saveAnswer(attemptId, questionId, input)
  );
  handleTrusted("quiz:navigate", (_event, attemptId, toIndex) => quizService.navigate(attemptId, toIndex));
  handleTrusted("quiz:advance", (_event, attemptId, fromIndex, reason) =>
    quizService.advance(attemptId, fromIndex, reason === "timeout" ? "timeout" : "manual")
  );
  handleTrusted("quiz:submit", (_event, attemptId, reason) =>
    quizService.submitQuiz(attemptId, reason === "timeout" ? "timeout" : "manual")
  );
  handleTrusted("quiz:pause", (_event, attemptId) => quizService.pauseAttempt(attemptId));
  handleTrusted("quiz:resume", (_event, attemptId) => quizService.resumeAttempt(attemptId));
  handleTrusted("quiz:discard", (_event, attemptId) => quizService.discardAttempt(attemptId));
  handleTrusted("quiz:deleteAttempt", (_event, attemptId) => quizService.deleteAttempt(attemptId));
  handleTrusted("quiz:history", () => quizService.getHistory());
  handleTrusted("quiz:stats", () => quizService.getStats());
}

function registerWebScannerHandlers(handleTrusted) {
  handleTrusted("webScanner:getHistory", () => webScannerService.listScans());
  handleTrusted("webScanner:get", (_event, id) => webScannerService.getScan(id));
  handleTrusted("webScanner:delete", (_event, id) => webScannerService.deleteScan(id));
  handleTrusted("webScanner:export", (_event, id, format) =>
    webScannerService.exportScan(id, format === "csv" || format === "txt" ? format : "json")
  );
  handleTrusted("webScanner:cancel", (_event, requestId) =>
    webScannerService.cancelScan(typeof requestId === "string" ? requestId : null)
  );
  handleTrusted("webScanner:start", (event, url, requestId) => {
    if (!isValidRequestId(requestId)) {
      throw new Error("Invalid request.");
    }
    return webScannerService.startScan(url, {
      requestId,
      emit: (payload) => {
        if (!event.sender.isDestroyed()) {
          event.sender.send("webScanner:progress", payload);
        }
      },
    });
  });
}

function registerScannerHandlers(handleTrusted, getMainWindow) {
  handleTrusted("scanner:getEngineStatus", () => scannerService.getEngineStatus());
  handleTrusted("scanner:list", () => scannerService.listScans());
  handleTrusted("scanner:get", (_event, id) => scannerService.getScan(id));
  handleTrusted("scanner:delete", (_event, id) => scannerService.deleteScan(id));
  handleTrusted("scanner:export", (_event, id) => scannerService.exportScanReport(id));
  handleTrusted("scanner:listQuarantine", () => scannerService.listQuarantine());
  handleTrusted("scanner:pickTargets", (_event, mode) =>
    scannerService.pickTargets(getMainWindow(), mode === "directory" ? "directory" : "files")
  );
  handleTrusted("scanner:cancel", (_event, requestId) =>
    scannerService.cancelScan(typeof requestId === "string" ? requestId : null)
  );
  handleTrusted("scanner:quarantine", (_event, input) => {
    if (!input || typeof input !== "object" || typeof input.filePath !== "string") {
      throw new Error("Invalid quarantine request.");
    }
    return scannerService.quarantineThreat(input);
  });
  handleTrusted("scanner:restoreQuarantine", (_event, id) => scannerService.restoreQuarantine(id));
  handleTrusted("scanner:deleteQuarantine", (_event, id) => scannerService.deleteQuarantine(id));
  handleTrusted("scanner:start", (event, paths, requestId) => {
    if (!isValidRequestId(requestId)) {
      throw new Error("Invalid request.");
    }
    if (!Array.isArray(paths) || paths.length === 0 || paths.length > 200) {
      throw new Error("Invalid scan targets.");
    }
    if (!paths.every((p) => typeof p === "string" && p.length > 0 && p.length <= 4096)) {
      throw new Error("Invalid scan targets.");
    }
    return scannerService.startScan(paths, {
      requestId,
      emit: (payload) => {
        if (!event.sender.isDestroyed()) {
          event.sender.send("scanner:progress", payload);
        }
      },
    });
  });
}

function registerBgRemoveHandlers(handleTrusted, getMainWindow) {
  handleTrusted("bgRemove:getStatus", () => bgRemoveService.getStatus());
  handleTrusted("bgRemove:downloadModel", (event) =>
    bgRemoveService.downloadModel({
      emit: (payload) => {
        if (!event.sender.isDestroyed()) {
          event.sender.send("bgRemove:modelProgress", payload);
        }
      },
    })
  );
  handleTrusted("bgRemove:cancelDownload", () => bgRemoveService.cancelDownload());
  handleTrusted("bgRemove:pickImages", () => bgRemoveService.pickImages(getMainWindow()));
  handleTrusted("bgRemove:pickBackgroundImage", () =>
    bgRemoveService.pickBackgroundImage(getMainWindow())
  );
  handleTrusted("bgRemove:importDropped", (_event, input) =>
    bgRemoveService.importDroppedImage(input)
  );
  handleTrusted("bgRemove:loadImage", (_event, filePath) => {
    if (typeof filePath !== "string" || !filePath || filePath.length > 4096) {
      throw new Error("Invalid image path.");
    }
    return bgRemoveService.loadImage(filePath);
  });
  handleTrusted("bgRemove:process", (event, sourcePath, requestId) => {
    if (!isValidRequestId(requestId)) {
      throw new Error("Invalid request.");
    }
    if (typeof sourcePath !== "string" || !sourcePath || sourcePath.length > 4096) {
      throw new Error("Invalid image path.");
    }
    const cancelOnClose = () => bgRemoveService.cancelProcess(requestId);
    event.sender.once("destroyed", cancelOnClose);
    return bgRemoveService
      .processImage(sourcePath, {
        requestId,
        emit: (payload) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send("bgRemove:progress", payload);
          }
        },
      })
      .finally(() => {
        event.sender.removeListener("destroyed", cancelOnClose);
      });
  });
  handleTrusted("bgRemove:cancel", (_event, requestId) =>
    bgRemoveService.cancelProcess(typeof requestId === "string" ? requestId : null)
  );
  handleTrusted("bgRemove:previewCompose", (_event, input) =>
    bgRemoveService.previewCompose(input)
  );
  handleTrusted("bgRemove:export", (_event, input) =>
    bgRemoveService.exportImage(getMainWindow(), input)
  );
}

function registerSeoToolkitHandlers(handleTrusted) {
  handleTrusted("seoToolkit:getHistory", () => seoToolkitService.listReports());
  handleTrusted("seoToolkit:get", (_event, id) => seoToolkitService.getReport(id));
  handleTrusted("seoToolkit:delete", (_event, id) => seoToolkitService.deleteReport(id));
  handleTrusted("seoToolkit:export", (_event, id, format) => seoToolkitService.exportReport(id, format));
  handleTrusted("seoToolkit:cancel", (_event, requestId) =>
    seoToolkitService.cancelRun(typeof requestId === "string" ? requestId : null)
  );
  handleTrusted("seoToolkit:start", (event, input, requestId) => {
    if (!isValidRequestId(requestId)) {
      throw new Error("Invalid request.");
    }
    if (!input || typeof input !== "object") {
      throw new Error("Invalid SEO scan request.");
    }
    const cancelOnClose = () => seoToolkitService.cancelRun(requestId);
    event.sender.once("destroyed", cancelOnClose);
    return seoToolkitService
      .startRun(input, {
        requestId,
        emit: (payload) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send("seoToolkit:progress", payload);
          }
        },
      })
      .finally(() => {
        event.sender.removeListener("destroyed", cancelOnClose);
      });
  });
  handleTrusted("seoToolkit:gscStatus", () => seoToolkitService.getGscStatus());
  handleTrusted("seoToolkit:gscSaveConfig", (_event, input) => seoToolkitService.saveGoogleConfig(input));
  handleTrusted("seoToolkit:gscConnect", () => seoToolkitService.connectGoogle());
  handleTrusted("seoToolkit:gscDisconnect", () => seoToolkitService.disconnectGoogle());
  handleTrusted("seoToolkit:gscSites", () => seoToolkitService.listSites());
  handleTrusted("seoToolkit:gscSitemaps", (_event, siteUrl) => seoToolkitService.listSitemaps(siteUrl));
  handleTrusted("seoToolkit:gscSubmitSitemap", (_event, siteUrl, feedpath) =>
    seoToolkitService.submitSitemap(siteUrl, feedpath)
  );
  handleTrusted("seoToolkit:gscDeleteSitemap", (_event, siteUrl, feedpath) =>
    seoToolkitService.deleteSitemap(siteUrl, feedpath)
  );
  handleTrusted("seoToolkit:gscInspect", (_event, siteUrl, inspectionUrl) =>
    seoToolkitService.inspectUrl(siteUrl, inspectionUrl)
  );
  handleTrusted("seoToolkit:gscAnalytics", (_event, siteUrl, input) =>
    seoToolkitService.searchAnalytics(siteUrl, input)
  );
}
