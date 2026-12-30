const { contextBridge, ipcRenderer } = require("electron");

function invoke(channel, ...args) {
  return ipcRenderer.invoke(channel, ...args);
}

contextBridge.exposeInMainWorld("todoAPI", {
  getProjects: () => invoke("projects:getAll"),
  getProject: (id) => invoke("projects:getById", id),
  createProject: (input) => invoke("projects:create", input),
  updateProject: (id, input) => invoke("projects:update", id, input),
  deleteProject: (id) => invoke("projects:delete", id),
  getProjectActivities: (id) => invoke("projects:getActivities", id),
  getTaskLists: (projectId) => invoke("taskLists:getByProject", projectId),
  getTaskList: (id) => invoke("taskLists:getById", id),
  createTaskList: (projectId, input) => invoke("taskLists:create", projectId, input),
  updateTaskList: (id, input) => invoke("taskLists:update", id, input),
  deleteTaskList: (id) => invoke("taskLists:delete", id),
  getTodos: () => invoke("todos:getAll"),
  getTodosByList: (listId) => invoke("todos:getByList", listId),
  getTodo: (id) => invoke("todos:getById", id),
  createTodo: (todo) => invoke("todos:create", todo),
  updateTodo: (id, todo) => invoke("todos:update", id, todo),
  deleteTodo: (id) => invoke("todos:delete", id),
  toggleTodo: (id) => invoke("todos:toggle", id),
  clearCompleted: () => invoke("todos:clearCompleted"),
  clearAll: () => invoke("todos:clearAll"),
  getStats: () => invoke("todos:getStats"),
  getStatsByList: (listId) => invoke("todos:getStatsByList", listId),
});

contextBridge.exposeInMainWorld("settingsAPI", {
  getSettings: () => invoke("settings:get"),
  updateSettings: (patch) => invoke("settings:update", patch),
});

contextBridge.exposeInMainWorld("sessionAPI", {
  get: () => invoke("session:get"),
  patch: (patch) => invoke("session:patch", patch),
});

contextBridge.exposeInMainWorld("clipboardAPI", {
  getItems: () => invoke("clipboard:getAll"),
  searchItems: (query) => invoke("clipboard:search", query),
  getItem: (id) => invoke("clipboard:getById", id),
  copyAgain: (id) => invoke("clipboard:copyAgain", id),
  deleteItem: (id) => invoke("clipboard:delete", id),
  togglePin: (id) => invoke("clipboard:togglePin", id),
  onChanged: (callback) => {
    const listener = (_event, change) => callback(change);
    ipcRenderer.on("clipboard:changed", listener);
    return () => ipcRenderer.removeListener("clipboard:changed", listener);
  },
});

contextBridge.exposeInMainWorld("markdownAPI", {
  getDocuments: () => invoke("markdown:getAll"),
  getDocument: (id) => invoke("markdown:getById", id),
  saveDocument: (input) => invoke("markdown:save", input),
  deleteDocument: (id) => invoke("markdown:delete", id),
});

contextBridge.exposeInMainWorld("aiAPI", {
  getStatus: (purpose, fresh) => invoke("ai:status", purpose, fresh),
  getVisionStatus: (fresh) => invoke("ai:visionStatus", fresh),
  getConversations: () => invoke("ai:getConversations"),
  createConversation: () => invoke("ai:createConversation"),
  getConversation: (id) => invoke("ai:getConversation", id),
  getSessionStats: (id, purpose) => invoke("ai:getSessionStats", id, purpose),
  recordActivity: (id, entry) => invoke("ai:recordActivity", id, entry),
  deleteConversation: (id) => invoke("ai:deleteConversation", id),
  getDraft: () => invoke("ai:getDraft"),
  saveDraft: (content) => invoke("ai:saveDraft", content),
  sendMessage: (conversationId, content, purpose, auto) =>
    invoke("ai:sendMessage", conversationId, content, purpose, auto),
  sendImageMessage: (conversationId, content, image, auto) =>
    invoke("ai:sendImageMessage", conversationId, content, image, auto),
  retry: (conversationId, purpose, auto) => invoke("ai:retry", conversationId, purpose, auto),
  onStream: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("ai:stream", listener);
    return () => ipcRenderer.removeListener("ai:stream", listener);
  },
});

contextBridge.exposeInMainWorld("aiConfigAPI", {
  get: () => invoke("aiConfig:get"),
  saveProvider: (input) => invoke("aiConfig:saveProvider", input),
  deleteProvider: (id) => invoke("aiConfig:deleteProvider", id),
  testProvider: (id) => invoke("aiConfig:testProvider", id),
  previewModels: (input) => invoke("aiConfig:previewModels", input),
  discoverModels: (id) => invoke("aiConfig:discoverModels", id),
  addDiscovered: (id, modelIds) => invoke("aiConfig:addDiscovered", id, modelIds),
  saveModel: (input) => invoke("aiConfig:saveModel", input),
  deleteModel: (id) => invoke("aiConfig:deleteModel", id),
  testModel: (id) => invoke("aiConfig:testModel", id),
  saveAssignment: (purpose, input) => invoke("aiConfig:saveAssignment", purpose, input),
  savePreferences: (input) => invoke("aiConfig:savePreferences", input),
  getUsage: () => invoke("aiConfig:getUsage"),
  clearUsage: () => invoke("aiConfig:clearUsage"),
});

contextBridge.exposeInMainWorld("webScannerAPI", {
  start: (url, requestId) => invoke("webScanner:start", url, requestId),
  cancel: (requestId) => invoke("webScanner:cancel", requestId),
  getHistory: () => invoke("webScanner:getHistory"),
  getScan: (id) => invoke("webScanner:get", id),
  deleteScan: (id) => invoke("webScanner:delete", id),
  exportReport: (id, format) => invoke("webScanner:export", id, format),
  onProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("webScanner:progress", listener);
    return () => ipcRenderer.removeListener("webScanner:progress", listener);
  },
});

contextBridge.exposeInMainWorld("webAuditAPI", {
  start: (url, requestId) => invoke("webAudit:start", url, requestId),
  cancel: (requestId) => invoke("webAudit:cancel", requestId),
  getHistory: () => invoke("webAudit:getHistory"),
  getAudit: (id) => invoke("webAudit:get", id),
  deleteAudit: (id) => invoke("webAudit:delete", id),
  onProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("webAudit:progress", listener);
    return () => ipcRenderer.removeListener("webAudit:progress", listener);
  },
});

contextBridge.exposeInMainWorld("seoToolkitAPI", {
  start: (input, requestId) => invoke("seoToolkit:start", input, requestId),
  cancel: (requestId) => invoke("seoToolkit:cancel", requestId),
  getHistory: () => invoke("seoToolkit:getHistory"),
  getReport: (id) => invoke("seoToolkit:get", id),
  deleteReport: (id) => invoke("seoToolkit:delete", id),
  exportReport: (id, format) => invoke("seoToolkit:export", id, format),
  gscStatus: () => invoke("seoToolkit:gscStatus"),
  gscSaveConfig: (input) => invoke("seoToolkit:gscSaveConfig", input),
  gscConnect: () => invoke("seoToolkit:gscConnect"),
  gscDisconnect: () => invoke("seoToolkit:gscDisconnect"),
  gscSites: () => invoke("seoToolkit:gscSites"),
  gscSitemaps: (siteUrl) => invoke("seoToolkit:gscSitemaps", siteUrl),
  gscSubmitSitemap: (siteUrl, feedpath) => invoke("seoToolkit:gscSubmitSitemap", siteUrl, feedpath),
  gscDeleteSitemap: (siteUrl, feedpath) => invoke("seoToolkit:gscDeleteSitemap", siteUrl, feedpath),
  gscInspect: (siteUrl, inspectionUrl) => invoke("seoToolkit:gscInspect", siteUrl, inspectionUrl),
  gscAnalytics: (siteUrl, input) => invoke("seoToolkit:gscAnalytics", siteUrl, input),
  onProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("seoToolkit:progress", listener);
    return () => ipcRenderer.removeListener("seoToolkit:progress", listener);
  },
});

contextBridge.exposeInMainWorld("tracerouteAPI", {
  start: (target, requestId) => invoke("traceroute:start", target, requestId),
  cancel: (requestId) => invoke("traceroute:cancel", requestId),
  getHistory: () => invoke("traceroute:getHistory"),
  getTrace: (id) => invoke("traceroute:get", id),
  deleteTrace: (id) => invoke("traceroute:delete", id),
  onProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("traceroute:progress", listener);
    return () => ipcRenderer.removeListener("traceroute:progress", listener);
  },
});

contextBridge.exposeInMainWorld("quizAPI", {
  generate: (config, requestId) => invoke("quiz:generate", config, requestId),
  cancelGenerate: (requestId) => invoke("quiz:cancelGenerate", requestId),
  onGenerateProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("quiz:generateProgress", listener);
    return () => ipcRenderer.removeListener("quiz:generateProgress", listener);
  },
  list: () => invoke("quiz:list"),
  deleteQuiz: (quizId) => invoke("quiz:delete", quizId),
  start: (quizId, options) => invoke("quiz:start", quizId, options),
  getActive: () => invoke("quiz:getActive"),
  getById: (attemptId) => invoke("quiz:getById", attemptId),
  saveAnswer: (attemptId, questionId, input) => invoke("quiz:saveAnswer", attemptId, questionId, input),
  navigate: (attemptId, toIndex) => invoke("quiz:navigate", attemptId, toIndex),
  advance: (attemptId, fromIndex, reason) => invoke("quiz:advance", attemptId, fromIndex, reason),
  submit: (attemptId, reason) => invoke("quiz:submit", attemptId, reason),
  pause: (attemptId) => invoke("quiz:pause", attemptId),
  resume: (attemptId) => invoke("quiz:resume", attemptId),
  discard: (attemptId) => invoke("quiz:discard", attemptId),
  deleteAttempt: (attemptId) => invoke("quiz:deleteAttempt", attemptId),
  history: () => invoke("quiz:history"),
  stats: () => invoke("quiz:stats"),
  ai: {
    getConfig: () => invoke("quizAi:getConfig"),
    saveConfig: (patch) => invoke("quizAi:saveConfig", patch),
    getModels: (baseUrl) => invoke("quizAi:getModels", baseUrl),
    checkConnection: (input) => invoke("quizAi:checkConnection", input),
    analyzePerformance: (attemptId, force) => invoke("quizAi:analyzePerformance", attemptId, force),
  },
});

contextBridge.exposeInMainWorld("scannerAPI", {
  getEngineStatus: () => invoke("scanner:getEngineStatus"),
  pickTargets: (mode) => invoke("scanner:pickTargets", mode),
  start: (paths, requestId) => invoke("scanner:start", paths, requestId),
  cancel: (requestId) => invoke("scanner:cancel", requestId),
  list: () => invoke("scanner:list"),
  get: (id) => invoke("scanner:get", id),
  deleteScan: (id) => invoke("scanner:delete", id),
  exportReport: (id) => invoke("scanner:export", id),
  listQuarantine: () => invoke("scanner:listQuarantine"),
  quarantine: (input) => invoke("scanner:quarantine", input),
  restoreQuarantine: (id) => invoke("scanner:restoreQuarantine", id),
  deleteQuarantine: (id) => invoke("scanner:deleteQuarantine", id),
  onProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("scanner:progress", listener);
    return () => ipcRenderer.removeListener("scanner:progress", listener);
  },
});

contextBridge.exposeInMainWorld("bgRemoveAPI", {
  getStatus: () => invoke("bgRemove:getStatus"),
  downloadModel: () => invoke("bgRemove:downloadModel"),
  cancelDownload: () => invoke("bgRemove:cancelDownload"),
  pickImages: () => invoke("bgRemove:pickImages"),
  pickBackgroundImage: () => invoke("bgRemove:pickBackgroundImage"),
  importDropped: (input) => invoke("bgRemove:importDropped", input),
  loadImage: (filePath) => invoke("bgRemove:loadImage", filePath),
  process: (sourcePath, requestId) => invoke("bgRemove:process", sourcePath, requestId),
  cancel: (requestId) => invoke("bgRemove:cancel", requestId),
  previewCompose: (input) => invoke("bgRemove:previewCompose", input),
  exportImage: (input) => invoke("bgRemove:export", input),
  onProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("bgRemove:progress", listener);
    return () => ipcRenderer.removeListener("bgRemove:progress", listener);
  },
  onModelProgress: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("bgRemove:modelProgress", listener);
    return () => ipcRenderer.removeListener("bgRemove:modelProgress", listener);
  },
});

contextBridge.exposeInMainWorld("windowAPI", {
  minimize: () => ipcRenderer.send("window:minimize"),
  maximize: () => ipcRenderer.send("window:maximize"),
  close: () => ipcRenderer.send("window:close"),
  isMaximized: () => invoke("window:isMaximized"),
  onMaximizedChange: (callback) => {
    const listener = (_event, value) => callback(value);
    ipcRenderer.on("window:maximized", listener);
    return () => ipcRenderer.removeListener("window:maximized", listener);
  },
});
