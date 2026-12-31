import { contextBridge, ipcRenderer } from 'electron';
import type { FloatingTimerPayload, QuietSillAPI } from '../src/types/workbench';

const api: QuietSillAPI = {
  system: {
    getInfo: () => ipcRenderer.invoke('system:getInfo'),
    getConfig: () => ipcRenderer.invoke('system:getConfig'),
    updateConfig: (patch) => ipcRenderer.invoke('system:updateConfig', patch),
    openDataDir: () => ipcRenderer.invoke('system:openDataDir'),
    pickWorkspaceDir: () => ipcRenderer.invoke('system:pickWorkspaceDir'),
    switchWorkspaceDir: (input) => ipcRenderer.invoke('system:switchWorkspaceDir', input),
    resetWorkspaceDir: (mode) => ipcRenderer.invoke('system:resetWorkspaceDir', mode),
    exportBackupZip: () => ipcRenderer.invoke('system:exportBackupZip'),
    importBackupZip: () => ipcRenderer.invoke('system:importBackupZip'),
    listAutoSnapshots: () => ipcRenderer.invoke('system:listAutoSnapshots'),
    createSnapshotNow: () => ipcRenderer.invoke('system:createSnapshotNow'),
    restoreAutoSnapshot: (fileName) => ipcRenderer.invoke('system:restoreAutoSnapshot', fileName),
    setFullscreen: (flag) => ipcRenderer.invoke('system:setFullscreen', flag),
    toggleFloatingTimer: (show) => ipcRenderer.invoke('system:toggleFloatingTimer', show),
    syncFloatingTimer: (payload: FloatingTimerPayload) =>
      ipcRenderer.send('floating:sync', payload),
    sendFloatingAction: (action) => ipcRenderer.send('floating:action', action),
    onFloatingUpdate: (cb) => {
      const listener = (_event: Electron.IpcRendererEvent, payload: FloatingTimerPayload) =>
        cb(payload);
      ipcRenderer.on('floating:update', listener);
      return () => ipcRenderer.removeListener('floating:update', listener);
    },
    onFloatingAction: (cb) => {
      const listener = (
        _event: Electron.IpcRendererEvent,
        action: 'toggle' | 'reset' | 'openMain' | 'close'
      ) => cb(action);
      ipcRenderer.on('floating:action-forward', listener);
      return () => ipcRenderer.removeListener('floating:action-forward', listener);
    },
    getDndStatus: () => ipcRenderer.invoke('system:getDndStatus'),
    setDndActive: (active) => ipcRenderer.invoke('system:setDndActive', active),
    toggleQuickCapture: (show) => ipcRenderer.invoke('system:toggleQuickCapture', show),
    onQuickCaptureSaved: (cb) => {
      const listener = (_event: Electron.IpcRendererEvent, kind: 'memo' | 'todo') => cb(kind);
      ipcRenderer.on('quick-capture:saved', listener);
      return () => ipcRenderer.removeListener('quick-capture:saved', listener);
    },
    setAutoLaunch: (enabled) => ipcRenderer.invoke('system:setAutoLaunch', enabled),
    setQuickCaptureShortcut: (accelerator) =>
      ipcRenderer.invoke('system:setQuickCaptureShortcut', accelerator),
    notify: (title, body) => ipcRenderer.invoke('system:notify', title, body),
    checkForUpdates: () => ipcRenderer.invoke('system:checkForUpdates'),
    openExternalUrl: (url) => ipcRenderer.invoke('system:openExternalUrl', url),
  },
  checkin: {
    list: () => ipcRenderer.invoke('checkin:list'),
    upsert: (input) => ipcRenderer.invoke('checkin:upsert', input),
    stats: () => ipcRenderer.invoke('checkin:stats'),
  },
  todos: {
    list: () => ipcRenderer.invoke('todos:list'),
    create: (input) => ipcRenderer.invoke('todos:create', input),
    update: (id, patch) => ipcRenderer.invoke('todos:update', id, patch),
    remove: (id) => ipcRenderer.invoke('todos:remove', id),
    addSubtask: (todoId, title) => ipcRenderer.invoke('todos:addSubtask', todoId, title),
    toggleSubtask: (subtaskId) => ipcRenderer.invoke('todos:toggleSubtask', subtaskId),
    removeSubtask: (subtaskId) => ipcRenderer.invoke('todos:removeSubtask', subtaskId),
  },
  pomodoro: {
    listSessions: (days) => ipcRenderer.invoke('pomodoro:listSessions', days),
    recordSession: (input) => ipcRenderer.invoke('pomodoro:recordSession', input),
    todaySummary: () => ipcRenderer.invoke('pomodoro:todaySummary'),
  },
  notes: {
    list: () => ipcRenderer.invoke('notes:list'),
    get: (id) => ipcRenderer.invoke('notes:get', id),
    save: (doc) => ipcRenderer.invoke('notes:save', doc),
    remove: (id) => ipcRenderer.invoke('notes:remove', id),
    saveImage: (dataUrl, ext) => ipcRenderer.invoke('notes:saveImage', dataUrl, ext),
    importFiles: () => ipcRenderer.invoke('notes:importFiles'),
    exportFile: (input) => ipcRenderer.invoke('notes:exportFile', input),
    exportAllZip: () => ipcRenderer.invoke('notes:exportAllZip'),
    pushToFlashcards: (cards) => ipcRenderer.invoke('notes:pushToFlashcards', cards),
  },
  diagrams: {
    listMindMaps: () => ipcRenderer.invoke('diagrams:listMindMaps'),
    saveMindMap: (doc) => ipcRenderer.invoke('diagrams:saveMindMap', doc),
    removeMindMap: (id) => ipcRenderer.invoke('diagrams:removeMindMap', id),
    importMindMaps: () => ipcRenderer.invoke('diagrams:importMindMaps'),
    exportMindMap: (input) => ipcRenderer.invoke('diagrams:exportMindMap', input),
    listFlowcharts: () => ipcRenderer.invoke('diagrams:listFlowcharts'),
    saveFlowchart: (doc) => ipcRenderer.invoke('diagrams:saveFlowchart', doc),
    removeFlowchart: (id) => ipcRenderer.invoke('diagrams:removeFlowchart', id),
    importFlowcharts: () => ipcRenderer.invoke('diagrams:importFlowcharts'),
    exportFlowchart: (input) => ipcRenderer.invoke('diagrams:exportFlowchart', input),
  },
  media: {
    importWallpaper: () => ipcRenderer.invoke('media:importWallpaper'),
    scanWallpaperEngine: () => ipcRenderer.invoke('media:scanWallpaperEngine'),
    removeWallpaper: (id) => ipcRenderer.invoke('media:removeWallpaper', id),
    importMusic: () => ipcRenderer.invoke('media:importMusic'),
    removeMusic: (id) => ipcRenderer.invoke('media:removeMusic', id),
  },
  plugins: {
    list: () => ipcRenderer.invoke('plugins:list'),
    installFromJson: (rawJson) => ipcRenderer.invoke('plugins:installFromJson', rawJson),
    setEnabled: (id, enabled) => ipcRenderer.invoke('plugins:setEnabled', id, enabled),
    remove: (id) => ipcRenderer.invoke('plugins:remove', id),
    getEntryHtml: (id, themeVars) => ipcRenderer.invoke('plugins:getEntryHtml', id, themeVars),
    invokeSdk: (pluginId, method, args) =>
      ipcRenderer.invoke('plugins:invokeSdk', pluginId, method, args),
  },
  search: {
    query: (q) => ipcRenderer.invoke('search:query', q),
  },
  memos: {
    list: (includeArchived) => ipcRenderer.invoke('memos:list', includeArchived),
    create: (content) => ipcRenderer.invoke('memos:create', content),
    archive: (id, archived) => ipcRenderer.invoke('memos:archive', id, archived),
    remove: (id) => ipcRenderer.invoke('memos:remove', id),
    convertToTodo: (id) => ipcRenderer.invoke('memos:convertToTodo', id),
  },
  timeblocks: {
    listByDate: (date) => ipcRenderer.invoke('timeblocks:listByDate', date),
    create: (input) => ipcRenderer.invoke('timeblocks:create', input),
    update: (id, patch) => ipcRenderer.invoke('timeblocks:update', id, patch),
    remove: (id) => ipcRenderer.invoke('timeblocks:remove', id),
  },
  milestones: {
    list: () => ipcRenderer.invoke('milestones:list'),
    create: (input) => ipcRenderer.invoke('milestones:create', input),
    update: (id, patch) => ipcRenderer.invoke('milestones:update', id, patch),
    remove: (id) => ipcRenderer.invoke('milestones:remove', id),
  },
  snippets: {
    list: () => ipcRenderer.invoke('snippets:list'),
    save: (input) => ipcRenderer.invoke('snippets:save', input),
    remove: (id) => ipcRenderer.invoke('snippets:remove', id),
  },
  review: {
    generateWeekly: (days) => ipcRenderer.invoke('review:generateWeekly', days),
    saveWeeklyAsNote: (days) => ipcRenderer.invoke('review:saveWeeklyAsNote', days),
  },
  zotero: {
    status: () => ipcRenderer.invoke('zotero:status'),
    search: (query, limit) => ipcRenderer.invoke('zotero:search', query, limit),
  },
  trash: {
    list: () => ipcRenderer.invoke('trash:list'),
    restore: (kind, id) => ipcRenderer.invoke('trash:restore', kind, id),
    purge: (kind, id) => ipcRenderer.invoke('trash:purge', kind, id),
    empty: () => ipcRenderer.invoke('trash:empty'),
  },
  pdf: {
    list: () => ipcRenderer.invoke('pdf:list'),
    openDialog: () => ipcRenderer.invoke('pdf:openDialog'),
    updateMeta: (id, patch) => ipcRenderer.invoke('pdf:updateMeta', id, patch),
    remove: (id) => ipcRenderer.invoke('pdf:remove', id),
    appendExcerptToNote: (input) => ipcRenderer.invoke('pdf:appendExcerptToNote', input),
  },
};

contextBridge.exposeInMainWorld('quietsill', api);
