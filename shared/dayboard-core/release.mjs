/** Public compatibility metadata. Update the version when shared behavior changes. */
export const CORE_VERSION = '1.0.0';
export const CORE_API_VERSION = 1;
export const SUPPORTED_WORKSPACE_SCHEMAS = Object.freeze([1, 2, 3]);
export const CORE_CAPABILITIES = Object.freeze([
  'task-validation', 'status-transitions', 'recurrence', 'deadline-urgency',
  'workspace-backups', 'import-proposals', 'reviewed-imports', 'xlsx-reader',
  'display-preferences', 'task-cards', 'board-columns',
]);
