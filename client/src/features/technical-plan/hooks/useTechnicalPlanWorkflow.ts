import { useEffect, useState } from 'react';
import type { TechnicalPlanState } from '../types';

const initialState: TechnicalPlanState = {
  projectId: '',
  workflowKind: 'technical-plan',
  step: 'document-analysis',
  tenderFile: null,
  tenderFiles: [],
  originalPlanFile: null,
  originalPlanUsage: 'unknown',
  projectOverview: '',
  techRequirements: '',
  bidAnalysisMode: 'key',
  bidAnalysisSelectedTaskIds: [],
  bidAnalysisSkipped: false,
  bidAnalysisSkippedAt: null,
  bidAnalysisTasks: {},
  bidAnalysisProgress: 0,
  bidSectionMode: 'single',
  bidSections: [],
  bidSectionExtractionStatus: 'idle',
  bidSectionExtractionError: undefined,
  outlineMode: 'aligned',
  outlineExpansionMode: 'ai-complement',
  referenceKnowledgeDocumentIds: [],
  bidSectionExtractionTask: undefined,
  bidAnalysisTask: undefined,
  outlineGenerationTask: undefined,
  globalFactsTask: undefined,
  globalFacts: [],
  contentGenerationTask: undefined,
  contentGenerationSections: {},
  contentGenerationPlans: {},
  contentGenerationRuntime: undefined,
  outlineData: null,
};

export function useTechnicalPlanWorkflow() {
  const [state, setState] = useState<TechnicalPlanState>(initialState);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let mounted = true;

    const loadCurrentProjectState = async () => {
      try {
        const projectList = await window.citichic?.bidWriting.listProjects();
        const projectId = String(projectList?.active_project_id || projectList?.projects?.[0]?.id || '').trim();
        if (!projectId) throw new Error('缺少当前投标项目，无法读取技术方案');

        const storedState = await window.citichic?.technicalPlan.loadState(projectId);
        if (mounted && storedState) {
          setState({
            ...initialState,
            ...storedState,
            projectId,
            outlineExpansionMode: storedState.outlineExpansionMode || 'ai-complement',
          });
        }
      } catch (error) {
        console.warn('技术方案项目状态读取失败', error);
      } finally {
        if (mounted) setHydrated(true);
      }
    };

    void loadCurrentProjectState();
    window.addEventListener('focus', loadCurrentProjectState);

    return () => {
      mounted = false;
      window.removeEventListener('focus', loadCurrentProjectState);
    };
  }, []);

  return {
    hydrated,
    projectId: state.projectId,
    state,
    setState,
  };
}
