import assert from 'node:assert/strict';
import test from 'node:test';

import { isTechnicalPlanTaskEventForProject } from '../src/features/technical-plan/services/taskEventProject.ts';

test('accepts only technical-plan task events for the active project', () => {
  assert.equal(isTechnicalPlanTaskEventForProject({ project_id: 'project-a', task: { project_id: 'project-a' } }, 'project-a'), true);
  assert.equal(isTechnicalPlanTaskEventForProject({ project_id: 'project-b', task: { project_id: 'project-b' } }, 'project-a'), false);
  assert.equal(isTechnicalPlanTaskEventForProject({ task: {} }, 'project-a'), false);
  assert.equal(isTechnicalPlanTaskEventForProject({ project_id: 'project-a', task: {} }, ''), false);
});

test('falls back to the task project id when the event envelope omits it', () => {
  assert.equal(isTechnicalPlanTaskEventForProject({ task: { project_id: 'project-a' } }, 'project-a'), true);
  assert.equal(isTechnicalPlanTaskEventForProject({ task: { project_id: 'project-b' } }, 'project-a'), false);
});
