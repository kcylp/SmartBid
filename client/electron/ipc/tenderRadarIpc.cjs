'use strict';

const { ipcMain } = require('electron');

function registerTenderRadarIpc({ tenderRadarService }) {
  ipcMain.handle('tender-radar:fetch-all', () => tenderRadarService.fetchAll());
  ipcMain.handle('tender-radar:test-connection', (_event, sourceId) => tenderRadarService.testConnection(sourceId));
  ipcMain.handle('tender-radar:get-status', () => tenderRadarService.getStatus());
  ipcMain.handle('tender-radar:get-sources', () => tenderRadarService.getSourceList());
  ipcMain.handle('tender-radar:set-source-enabled', (_event, { sourceId, enabled }) => tenderRadarService.setSourceEnabled(sourceId, enabled));
  ipcMain.handle('tender-radar:query', (_event, filters) => tenderRadarService.store.queryAnnouncements(filters));
  ipcMain.handle('tender-radar:get-detail', (_event, id) => tenderRadarService.store.getAnnouncement(id));
  ipcMain.handle('tender-radar:mark-read', (_event, id) => tenderRadarService.store.markRead(id));
  ipcMain.handle('tender-radar:mark-all-read', () => tenderRadarService.store.markAllRead());
  ipcMain.handle('tender-radar:list-keywords', () => tenderRadarService.store.listKeywords());
  ipcMain.handle('tender-radar:add-keyword', (_event, payload) => tenderRadarService.store.addKeyword(payload));
  ipcMain.handle('tender-radar:remove-keyword', (_event, id) => tenderRadarService.store.removeKeyword(id));
  ipcMain.handle('tender-radar:toggle-keyword', (_event, { id, enabled }) => tenderRadarService.store.toggleKeyword(id, enabled));
  ipcMain.handle('tender-radar:get-fetch-logs', (_event, limit) => tenderRadarService.store.getFetchLogs(limit));
  ipcMain.handle('tender-radar:get-source-config', (_event, sourceId) => tenderRadarService.getSourceConfig(sourceId));
  ipcMain.handle('tender-radar:set-source-config', (_event, { sourceId, config }) => { tenderRadarService.setSourceConfig(sourceId, config); return { success: true }; });
}

module.exports = { registerTenderRadarIpc };
