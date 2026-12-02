/**
 * Synced zoom for the photo comparison: one zoom state drives both photos, so
 * they always show the same area. `x`/`y` are the shift as a fraction of the
 * photo box (0 = centred); `s` is the scale (1 = whole photo).
 */
export interface Zoom { s: number; x: number; y: number }

export const NO_ZOOM: Zoom = { s: 1, x: 0, y: 0 };
export const MAX_ZOOM = 5;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Keeps the photo covering its box: no empty edges when panning. */
export function clampZoom(z: Zoom): Zoom {
  const s = clamp(z.s, 1, MAX_ZOOM);
  const m = (s - 1) / 2;
  return { s, x: clamp(z.x, -m, m), y: clamp(z.y, -m, m) };
}

/** New scale `s`, keeping the point under (fx, fy) in place. fx/fy: position in the box, -0.5..0.5 from the centre. */
export function zoomAt(z: Zoom, s: number, fx = 0, fy = 0): Zoom {
  const next = clamp(s, 1, MAX_ZOOM);
  const k = next / z.s;
  return clampZoom({ s: next, x: fx - (fx - z.x) * k, y: fy - (fy - z.y) * k });
}

/** Moves the zoomed photo by (dx, dy), as fractions of the box. */
export function panBy(z: Zoom, dx: number, dy: number): Zoom {
  return clampZoom({ s: z.s, x: z.x + dx, y: z.y + dy });
}

export const zoomTransform = (z: Zoom) => `translate(${z.x * 100}%, ${z.y * 100}%) scale(${z.s})`;
