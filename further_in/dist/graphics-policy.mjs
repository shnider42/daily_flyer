// Bound rendering work by pixel count as well as browser/device scale. Large
// desktop windows otherwise multiply the GPU load even at the same quality.
const LEVELS = Object.freeze({
  low: {pixels: 960 * 540, dpr: .8, softwareWidth: 320},
  medium: {pixels: 1920 * 1080, dpr: 1.25, softwareWidth: 440},
  high: {pixels: 2560 * 1440, dpr: 2, softwareWidth: 640}
});
const positive = value => Number.isFinite(value) && value > 0 ? value : 1;
const level = quality => LEVELS[quality] ? quality : 'medium';

export function resolutionScale(value = 1) {
  return Number.isFinite(value) ? Math.max(.5, Math.min(1, value)) : 1;
}

export function webglResolution(viewWidth, viewHeight, dpr = 1, quality = 'medium', scale = 1) {
  const w = positive(viewWidth), h = positive(viewHeight), q = level(quality);
  const amount = resolutionScale(scale), limits = LEVELS[q];
  const ratio = Math.min(positive(dpr), limits.dpr, Math.sqrt(limits.pixels / (w * h))) * amount;
  return {
    width: Math.max(1, Math.floor(w * ratio)),
    height: Math.max(1, Math.floor(h * ratio)),
    pixelRatio: ratio, scale: amount, quality: q
  };
}

export function softwareResolution(viewWidth, viewHeight, quality = 'medium', scale = 1) {
  const w = positive(viewWidth), h = positive(viewHeight), q = level(quality);
  const amount = resolutionScale(scale);
  const ratio = Math.min(1, 440 / h, LEVELS[q].softwareWidth / w) * amount;
  return {
    width: Math.max(1, Math.floor(w * ratio)),
    height: Math.max(1, Math.floor(h * ratio)),
    pixelRatio: ratio, scale: amount, quality: q
  };
}
