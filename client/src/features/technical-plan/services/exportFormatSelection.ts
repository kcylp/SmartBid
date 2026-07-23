export const BUILT_IN_EXPORT_TEMPLATE_ID = '__builtin_standard__';

export function resolveTechnicalExportFormat<T>(
  selectedFormat: T | null | undefined,
  currentFormat: T | null | undefined,
  fallbackFormat: T,
): T {
  return selectedFormat ?? currentFormat ?? fallbackFormat;
}

