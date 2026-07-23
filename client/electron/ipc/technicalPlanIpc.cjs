const { ipcMain } = require('electron');

function registerTechnicalPlanIpc({ technicalPlanStore }) {
  const handleForProject = (channel, callback) => {
    ipcMain.handle(channel, (_event, projectId, ...args) => {
      technicalPlanStore.loadTechnicalPlan(projectId);
      return callback(...args);
    });
  };

  ipcMain.handle('technical-plan:load-state', (_event, projectId) => technicalPlanStore.loadTechnicalPlan(projectId));
  handleForProject('technical-plan:import-tender-document', () => technicalPlanStore.importTenderDocument());
  handleForProject('technical-plan:import-tender-announcement', (announcement) => technicalPlanStore.importTenderAnnouncement(announcement));
  handleForProject('technical-plan:import-original-plan-document', (originalPlanUsage) => technicalPlanStore.importOriginalPlanDocument(originalPlanUsage));
  handleForProject('technical-plan:check-bid-sections', () => technicalPlanStore.checkBidSections());
  handleForProject('technical-plan:select-bid-section', (selectedSection) => technicalPlanStore.selectBidSection(selectedSection));
  handleForProject('technical-plan:read-tender-markdown', () => technicalPlanStore.readTenderMarkdown());
  handleForProject('technical-plan:read-tender-source-markdown', (sourceId) => technicalPlanStore.readTenderSourceMarkdown(sourceId));
  handleForProject('technical-plan:read-original-plan-markdown', () => technicalPlanStore.readOriginalPlanMarkdown());
  handleForProject('technical-plan:update-step', (step) => technicalPlanStore.updateStep(step));
  handleForProject('technical-plan:set-workflow-kind', (workflowKind) => technicalPlanStore.setWorkflowKind(workflowKind));
  handleForProject('technical-plan:set-original-plan-usage', (originalPlanUsage) => technicalPlanStore.setOriginalPlanUsage(originalPlanUsage));
  handleForProject('technical-plan:switch-workflow-kind', (workflowKind) => technicalPlanStore.switchWorkflowKind(workflowKind));
  handleForProject('technical-plan:save-bid-analysis-config', (payload) => technicalPlanStore.saveBidAnalysisConfig(payload));
  handleForProject('technical-plan:save-outline-config', (payload) => technicalPlanStore.saveOutlineConfig(payload));
  handleForProject('technical-plan:save-outline', (outlineData) => technicalPlanStore.saveOutline(outlineData));
  handleForProject('technical-plan:save-global-facts', (globalFacts) => technicalPlanStore.saveGlobalFacts(globalFacts));
  handleForProject('technical-plan:save-content-generation-options', (options) => technicalPlanStore.saveContentGenerationOptions(options));
  handleForProject('technical-plan:save-chapter-content', (payload) => technicalPlanStore.saveChapterContent(payload));
  handleForProject('technical-plan:clear', () => technicalPlanStore.clearTechnicalPlan());
}

module.exports = {
  registerTechnicalPlanIpc,
};
