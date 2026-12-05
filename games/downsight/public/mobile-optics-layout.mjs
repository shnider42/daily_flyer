// DownSight-only optics placement. All coordinates are CSS pixels; this never
// rescales the primary controls or the toolbar's 44px buttons.
const TOOLBAR_WIDTH = 296;
const COMPACT_WIDTH = 248;
const TOOLBAR_HEIGHT = 58;
const SIDE_MARGIN = 14;
const EDGE_MARGIN = 8;
const GAP = 6;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const number = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;

function rectangle(value, id) {
  if (!value) return null;
  const left = number(value.left ?? value.x, NaN);
  const top = number(value.top ?? value.y, NaN);
  const width = number(value.width, NaN);
  const height = number(value.height, NaN);
  return [left, top, width, height].every(Number.isFinite) && width > 0 && height > 0
    ? {left, top, width, height, id: value.id || id} : null;
}

function overlapArea(a, b, gap = GAP) {
  const width = Math.max(0, Math.min(a.left + a.width, b.left + b.width + gap) - Math.max(a.left, b.left - gap));
  const height = Math.max(0, Math.min(a.top + a.height, b.top + b.height + gap) - Math.max(a.top, b.top - gap));
  return width * height;
}

/**
 * Place the optics row without covering either thumb or the central 64px sight
 * picture. `controls` is fitShooterLayout(...).controls; `obstacles` may contain
 * visible HUD button rectangles. Invalid/hidden (zero-area) obstacles are ignored.
 *
 * Returns {left, top, width, height, fits, overlaps}. Preferred width is 296px;
 * a cramped layout may use 248px by wrapping the label, without shrinking any
 * buttons. A false `fits` explicitly
 * reports an impossible layout. Its bounded fallback protects controls before
 * the sight picture; callers can reposition optional HUD instead of shrinking
 * hit targets. `overlaps` identifies the blocking rectangles and overlap areas.
 */
export function fitMobileOpticsLayout({width, height, safe = {}, controls = {}, obstacles = []} = {}) {
  const w = Math.max(1, number(width, 390));
  const h = Math.max(1, number(height, 844));
  const inset = Object.fromEntries(['left', 'right', 'top', 'bottom'].map(key => [key, Math.max(0, number(safe?.[key]))]));
  const leftBound = Math.min(w, inset.left + SIDE_MARGIN);
  const rightBound = Math.max(leftBound, w - inset.right - SIDE_MARGIN);
  const topBound = Math.min(h, inset.top + EDGE_MARGIN);
  const bottomBound = Math.max(topBound, h - inset.bottom - EDGE_MARGIN);
  const preferredWidth = Math.min(TOOLBAR_WIDTH, rightBound - leftBound);
  // Keep the fixed-height buttons even if a pathological viewport cannot contain
  // them. Normal supported phone viewports have ample height and at least 212px
  // of inner width (44 + 40 + 44 + 54 columns, gaps, padding and border).
  const rowHeight = TOOLBAR_HEIGHT;
  const minY = topBound, maxY = Math.max(minY, bottomBound - rowHeight);
  const primary = Object.entries(controls || {}).map(([id, rect]) => rectangle(rect, id)).filter(Boolean);
  const extra = (Array.isArray(obstacles) ? obstacles : []).map((rect, index) => rectangle(rect, `obstacle-${index}`)).filter(Boolean);
  const reticle = {left: w / 2 - 32, top: h / 2 - 32, width: 64, height: 64, id: 'reticle'};
  const blocks = [...primary, ...extra, reticle];
  const landscape = w > h;
  const firstControlTop = primary.length ? Math.min(...primary.map(rect => rect.top)) : bottomBound;
  const preferredY = landscape ? maxY : clamp(firstControlTop - rowHeight - GAP, minY, maxY);

  let best = null;
  for (const rowWidth of new Set([preferredWidth, Math.min(preferredWidth, COMPACT_WIDTH)])) {
    const minX = leftBound, maxX = Math.max(minX, rightBound - rowWidth);
    const centerX = clamp((w + inset.left - inset.right - rowWidth) / 2, minX, maxX);
    // A free axis-aligned rectangle can be slid until an edge meets a boundary or
    // obstacle. Checking those coordinates finds gaps without a pixel-grid scan.
    const xs = new Set([minX, maxX, centerX]);
    const ys = new Set([minY, maxY, preferredY]);
    for (const block of blocks) {
      xs.add(clamp(block.left - rowWidth - GAP, minX, maxX));
      xs.add(clamp(block.left + block.width + GAP, minX, maxX));
      ys.add(clamp(block.top - rowHeight - GAP, minY, maxY));
      ys.add(clamp(block.top + block.height + GAP, minY, maxY));
    }

    for (const top of ys) for (const left of xs) {
      const rect = {left, top, width: rowWidth, height: rowHeight};
      const collisions = blocks.map(block => ({id: block.id, area: overlapArea(rect, block)})).filter(hit => hit.area > 0.01);
      const primaryArea = collisions.filter(hit => hit.id !== 'reticle').reduce((sum, hit) => sum + hit.area, 0);
      const reticleArea = collisions.find(hit => hit.id === 'reticle')?.area || 0;
      const distance = Math.abs(left - centerX) + Math.abs(top - preferredY) * 1.2;
      const score = [collisions.length ? 1 : 0, primaryArea, reticleArea, preferredWidth - rowWidth, distance];
      if (!best || score.some((value, i) => value < best.score[i] && score.slice(0, i).every((before, j) => before === best.score[j]))) {
        best = {...rect, collisions, score};
      }
    }
  }

  const fitsBounds = best.width >= 212 && rowHeight <= bottomBound - topBound;
  const overlaps = best.collisions;
  if (!fitsBounds) overlaps.push({id: 'safe-area', area: Math.max(0, 212 - best.width) * rowHeight + Math.max(0, rowHeight - (bottomBound - topBound)) * best.width});
  return {left: best.left, top: best.top, width: best.width, height: rowHeight, fits: fitsBounds && !overlaps.length, overlaps};
}
