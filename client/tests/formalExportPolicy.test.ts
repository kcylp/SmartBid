import assert from 'node:assert/strict';
import test from 'node:test';

import { canExportFormalWordFromWorkbench } from '../src/features/bid-writing/services/formalExportPolicy.ts';

test('only the business workbench can export a formal Word document', () => {
  assert.equal(canExportFormalWordFromWorkbench('business'), true);
  assert.equal(canExportFormalWordFromWorkbench('technical'), false);
});
