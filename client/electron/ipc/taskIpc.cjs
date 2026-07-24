const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain } = require('electron');

function registerTaskIpc({ taskService }) {
  ipcMain.handle(IPC_CHANNELS.TASKS_START_BID_SECTION_EXTRACTION, (event, payload) => {
    taskService.subscribe(event.sender);
    return taskService.startBidSectionExtraction(payload);
  });
  ipcMain.handle(IPC_CHANNELS.TASKS_START_BID_ANALYSIS, (event, payload) => {
    taskService.subscribe(event.sender);
    return taskService.startBidAnalysis(payload);
  });
  ipcMain.handle(IPC_CHANNELS.TASKS_START_OUTLINE_GENERATION, (event, payload) => {
    taskService.subscribe(event.sender);
    return taskService.startOutlineGeneration(payload);
  });
  ipcMain.handle(IPC_CHANNELS.TASKS_START_GLOBAL_FACTS_GENERATION, (event, payload) => {
    taskService.subscribe(event.sender);
    return taskService.startGlobalFactsGeneration(payload);
  });
  ipcMain.handle(IPC_CHANNELS.TASKS_START_CONTENT_GENERATION, (event, payload) => {
    taskService.subscribe(event.sender);
    return taskService.startContentGeneration(payload);
  });
  ipcMain.handle(IPC_CHANNELS.TASKS_PAUSE_CONTENT_GENERATION, (event, payload) => {
    taskService.subscribe(event.sender);
    return taskService.pauseContentGeneration(payload);
  });
  ipcMain.handle(IPC_CHANNELS.TASKS_START_REJECTION_ITEMS_EXTRACTION, (event, payload) => {
    taskService.subscribe(event.sender);
    return taskService.startRejectionItemsExtraction(payload);
  });
  ipcMain.handle(IPC_CHANNELS.TASKS_START_REJECTION_CHECK, (event, payload) => {
    taskService.subscribe(event.sender);
    return taskService.startRejectionCheck(payload);
  });
  ipcMain.handle(IPC_CHANNELS.TASKS_START_DUPLICATE_ANALYSIS, (event, payload) => {
    taskService.subscribe(event.sender);
    return taskService.startDuplicateAnalysis(payload);
  });
  ipcMain.handle(IPC_CHANNELS.TASKS_GET_ACTIVE, (event, payload) => {
    taskService.subscribe(event.sender);
    return taskService.getActiveTasks(payload);
  });
  ipcMain.on(IPC_CHANNELS.TASKS_SUBSCRIBE, (event) => {
    taskService.subscribe(event.sender);
  });
}

module.exports = { registerTaskIpc };
