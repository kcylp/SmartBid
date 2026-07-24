const IPC_CHANNELS = require('../../shared/ipc-channels.json');
const { ipcMain } = require('electron');

function registerTechnicalPlanIpc({ technicalPlanStore }) {
  const handleForProject = (channel, callback) => {
    ipcMain.handle(channel, (_event, projectId, ...args) => {
      technicalPlanStore.loadTechnicalPlan(projectId);
      return callback(...args);
    });
  };

  ipcMain.handle(IPC_CHANNELS.TECHNICAL_PLAN_LOAD_STATE, (_event, projectId) => technicalPlanStore.loadTechnicalPlan(projectId));
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_IMPORT_TENDER_DOCUMENT, () => technicalPlanStore.importTenderDocument());
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_IMPORT_TENDER_ANNOUNCEMENT, (announcement) => technicalPlanStore.importTenderAnnouncement(announcement));
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_IMPORT_ORIGINAL_PLAN_DOCUMENT, (originalPlanUsage) => technicalPlanStore.importOriginalPlanDocument(originalPlanUsage));
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_CHECK_BID_SECTIONS, () => technicalPlanStore.checkBidSections());
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_SELECT_BID_SECTION, (selectedSection) => technicalPlanStore.selectBidSection(selectedSection));
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_READ_TENDER_MARKDOWN, () => technicalPlanStore.readTenderMarkdown());
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_READ_TENDER_SOURCE_MARKDOWN, (sourceId) => technicalPlanStore.readTenderSourceMarkdown(sourceId));
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_READ_ORIGINAL_PLAN_MARKDOWN, () => technicalPlanStore.readOriginalPlanMarkdown());
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_UPDATE_STEP, (step) => technicalPlanStore.updateStep(step));
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_SET_WORKFLOW_KIND, (workflowKind) => technicalPlanStore.setWorkflowKind(workflowKind));
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_SET_ORIGINAL_PLAN_USAGE, (originalPlanUsage) => technicalPlanStore.setOriginalPlanUsage(originalPlanUsage));
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_SWITCH_WORKFLOW_KIND, (workflowKind) => technicalPlanStore.switchWorkflowKind(workflowKind));
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_SAVE_BID_ANALYSIS_CONFIG, (payload) => technicalPlanStore.saveBidAnalysisConfig(payload));
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_SAVE_OUTLINE_CONFIG, (payload) => technicalPlanStore.saveOutlineConfig(payload));
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_SAVE_OUTLINE, (outlineData) => technicalPlanStore.saveOutline(outlineData));
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_SAVE_GLOBAL_FACTS, (globalFacts) => technicalPlanStore.saveGlobalFacts(globalFacts));
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_SAVE_CONTENT_GENERATION_OPTIONS, (options) => technicalPlanStore.saveContentGenerationOptions(options));
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_SAVE_CHAPTER_CONTENT, (payload) => technicalPlanStore.saveChapterContent(payload));
  handleForProject(IPC_CHANNELS.TECHNICAL_PLAN_CLEAR, () => technicalPlanStore.clearTechnicalPlan());
}

module.exports = {
  registerTechnicalPlanIpc,
};
