const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain } = require('electron');

function registerKnowledgeBaseIpc({ knowledgeBaseService }) {
  ipcMain.handle(IPC_CHANNELS.KNOWLEDGE_BASE_GET_MIGRATION_STATUS, () => knowledgeBaseService.getMigrationStatus());
  ipcMain.handle(IPC_CHANNELS.KNOWLEDGE_BASE_MIGRATE_LEGACY, () => knowledgeBaseService.migrateLegacy());
  ipcMain.handle(IPC_CHANNELS.KNOWLEDGE_BASE_LIST, () => knowledgeBaseService.list());
  ipcMain.handle(IPC_CHANNELS.KNOWLEDGE_BASE_CREATE_FOLDER, (_event, name) => knowledgeBaseService.createFolder(name));
  ipcMain.handle(IPC_CHANNELS.KNOWLEDGE_BASE_RENAME_FOLDER, (_event, folderId, name) => knowledgeBaseService.renameFolder(folderId, name));
  ipcMain.handle(IPC_CHANNELS.KNOWLEDGE_BASE_REORDER_FOLDER, (_event, draggedFolderId, targetFolderId, position) => knowledgeBaseService.reorderFolder(draggedFolderId, targetFolderId, position));
  ipcMain.handle(IPC_CHANNELS.KNOWLEDGE_BASE_DELETE_FOLDER, (_event, folderId) => knowledgeBaseService.deleteFolder(folderId));
  ipcMain.handle(IPC_CHANNELS.KNOWLEDGE_BASE_DELETE_DOCUMENT, (_event, documentId) => knowledgeBaseService.deleteDocument(documentId));
  ipcMain.handle(IPC_CHANNELS.KNOWLEDGE_BASE_MOVE_DOCUMENT, (_event, documentId, targetFolderId, targetDocumentId, position) => knowledgeBaseService.moveDocument(documentId, targetFolderId, targetDocumentId, position));
  ipcMain.handle(IPC_CHANNELS.KNOWLEDGE_BASE_UPLOAD_DOCUMENTS, (event, folderId) => knowledgeBaseService.uploadDocuments(folderId, event.sender));
  ipcMain.handle(IPC_CHANNELS.KNOWLEDGE_BASE_RETRY_DOCUMENT, (event, documentId) => knowledgeBaseService.retryDocument(documentId, event.sender));
  // batchSize 已忽略，服务端按模型上下文自动分段匹配
  ipcMain.handle(IPC_CHANNELS.KNOWLEDGE_BASE_START_MATCHING, (event, documentId, batchSize) => knowledgeBaseService.startMatching(documentId, batchSize, event.sender));
  ipcMain.handle(IPC_CHANNELS.KNOWLEDGE_BASE_READ_MARKDOWN, (_event, documentId) => knowledgeBaseService.readMarkdown(documentId));
  ipcMain.handle(IPC_CHANNELS.KNOWLEDGE_BASE_READ_ITEMS, (_event, documentId) => knowledgeBaseService.readItems(documentId));
  ipcMain.handle(IPC_CHANNELS.KNOWLEDGE_BASE_READ_ANALYSIS, (_event, documentId) => knowledgeBaseService.readAnalysis(documentId));
}

module.exports = { registerKnowledgeBaseIpc };
