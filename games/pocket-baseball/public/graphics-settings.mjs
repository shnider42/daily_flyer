// Local picture preferences only. They never enter a gameplay command or alter
// the recorded simulation, so each player can choose their own clear view.
export const DEFAULT_RUNNER_OPACITY = .25;
export const MIN_RUNNER_OPACITY = .10;
export const DEFAULT_RUNNER_PANEL_OPACITY = .20;
export const GRAPHICS_PRESETS = Object.freeze([
  Object.freeze({ id: 'low', label: 'Performance', description: 'Fewer scenery details and a lighter picture for smoother play.' }),
  Object.freeze({ id: 'auto', label: 'Balanced · auto', description: 'Full park character with automatic picture scaling as you play.' }),
  Object.freeze({ id: 'high', label: 'Detailed', description: 'More scenery detail and a sharper picture. Uses more graphics power.' }),
]);

export function normalizeRunnerOpacity(value) {
  if ((typeof value !== 'number' && typeof value !== 'string') || value === '') return DEFAULT_RUNNER_OPACITY;
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(1, Math.max(MIN_RUNNER_OPACITY, number)) : DEFAULT_RUNNER_OPACITY;
}

export function normalizeRunnerPanelOpacity(value) {
  if ((typeof value !== 'number' && typeof value !== 'string') || value === '') return DEFAULT_RUNNER_PANEL_OPACITY;
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(1, Math.max(0, number)) : DEFAULT_RUNNER_PANEL_OPACITY;
}

export function normalizeGraphicsQuality(value) {
  return GRAPHICS_PRESETS.some(preset => preset.id === value) ? value : 'auto';
}

export function graphicsQualityIndex(value) {
  return GRAPHICS_PRESETS.findIndex(preset => preset.id === normalizeGraphicsQuality(value));
}

export function graphicsQualityAt(index) {
  const number = Number(index);
  return Number.isInteger(number) && GRAPHICS_PRESETS[number] ? GRAPHICS_PRESETS[number].id : 'auto';
}

export function runnerVisibilityLabel(value) {
  const percent = Math.round(normalizeRunnerOpacity(value) * 100);
  return percent === 100 ? '100% · solid' : `${percent}% · see-through`;
}
