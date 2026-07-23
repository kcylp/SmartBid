interface ProjectTaskEvent {
  project_id?: unknown;
  task?: unknown;
}

function normalizeProjectId(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function getTechnicalPlanTaskEventProjectId(event: ProjectTaskEvent | null | undefined): string {
  const envelopeProjectId = normalizeProjectId(event?.project_id);
  if (envelopeProjectId) return envelopeProjectId;
  const task = event?.task && typeof event.task === 'object' ? event.task as { project_id?: unknown } : undefined;
  return normalizeProjectId(task?.project_id);
}

export function isTechnicalPlanTaskEventForProject(
  event: ProjectTaskEvent | null | undefined,
  activeProjectId: string,
): boolean {
  const normalizedActiveProjectId = normalizeProjectId(activeProjectId);
  return Boolean(normalizedActiveProjectId)
    && getTechnicalPlanTaskEventProjectId(event) === normalizedActiveProjectId;
}
