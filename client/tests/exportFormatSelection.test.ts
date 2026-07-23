import assert from 'node:assert/strict';
import test from 'node:test';

import {
  BUILT_IN_EXPORT_TEMPLATE_ID,
  resolveTechnicalExportFormat,
} from '../src/features/technical-plan/services/exportFormatSelection.ts';

test('uses the current built-in format when no saved template is selected', () => {
  const fallback = { marker: 'fallback' };
  const current = { marker: 'current' };

  assert.equal(BUILT_IN_EXPORT_TEMPLATE_ID, '__builtin_standard__');
  assert.equal(
    resolveTechnicalExportFormat(undefined, current, fallback),
    current,
  );
});

test('uses the selected saved template before the built-in format', () => {
  const fallback = { marker: 'fallback' };
  const current = { marker: 'current' };
  const selected = { marker: 'selected' };

  assert.equal(
    resolveTechnicalExportFormat(selected, current, fallback),
    selected,
  );
});

test('falls back to the application default when no format is available', () => {
  const fallback = { marker: 'fallback' };
  assert.equal(resolveTechnicalExportFormat(null, null, fallback), fallback);
});
