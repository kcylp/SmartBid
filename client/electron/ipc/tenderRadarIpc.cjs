'use strict';

const IPC_CHANNELS = require('../../shared/ipc-channels.json');

const { ipcMain } = require('electron');

function registerTenderRadarIpc({ tenderRadarService }) {
  ipcMain.handle(IPC_CHANNELS.TENDER_RADAR_FETCH_ALL, () => tenderRadarService.fetchAll());
  ipcMain.handle(IPC_CHANNELS.TENDER_RADAR_TEST_CONNECTION, (_event, sourceId) => tenderRadarService.testConnection(sourceId));
  ipcMain.handle(IPC_CHANNELS.TENDER_RADAR_GET_STATUS, () => tenderRadarService.getStatus());
  ipcMain.handle(IPC_CHANNELS.TENDER_RADAR_GET_SOURCES, () => tenderRadarService.getSourceList());
  ipcMain.handle(IPC_CHANNELS.TENDER_RADAR_SET_SOURCE_ENABLED, (_event, { sourceId, enabled }) => tenderRadarService.setSourceEnabled(sourceId, enabled));
  ipcMain.handle(IPC_CHANNELS.TENDER_RADAR_QUERY, (_event, filters) => tenderRadarService.store.queryAnnouncements(filters));
  ipcMain.handle(IPC_CHANNELS.TENDER_RADAR_GET_DETAIL, (_event, id) => tenderRadarService.store.getAnnouncement(id));
  ipcMain.handle(IPC_CHANNELS.TENDER_RADAR_MARK_READ, (_event, id) => tenderRadarService.store.markRead(id));
  ipcMain.handle(IPC_CHANNELS.TENDER_RADAR_MARK_ALL_READ, () => tenderRadarService.store.markAllRead());
  ipcMain.handle(IPC_CHANNELS.TENDER_RADAR_LIST_KEYWORDS, () => tenderRadarService.store.listKeywords());
  ipcMain.handle(IPC_CHANNELS.TENDER_RADAR_ADD_KEYWORD, (_event, payload) => tenderRadarService.store.addKeyword(payload));
  ipcMain.handle(IPC_CHANNELS.TENDER_RADAR_REMOVE_KEYWORD, (_event, id) => tenderRadarService.store.removeKeyword(id));
  ipcMain.handle(IPC_CHANNELS.TENDER_RADAR_TOGGLE_KEYWORD, (_event, { id, enabled }) => tenderRadarService.store.toggleKeyword(id, enabled));
  ipcMain.handle(IPC_CHANNELS.TENDER_RADAR_GET_FETCH_LOGS, (_event, limit) => tenderRadarService.store.getFetchLogs(limit));
  ipcMain.handle(IPC_CHANNELS.TENDER_RADAR_GET_SOURCE_CONFIG, (_event, sourceId) => tenderRadarService.getSourceConfig(sourceId));
  ipcMain.handle(IPC_CHANNELS.TENDER_RADAR_SET_SOURCE_CONFIG, (_event, { sourceId, config }) => { tenderRadarService.setSourceConfig(sourceId, config); return { success: true }; });
}

module.exports = { registerTenderRadarIpc };
