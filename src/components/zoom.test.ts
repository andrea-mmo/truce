import { clampZoom, MAX_ZOOM, NO_ZOOM, panBy, zoomAt } from './zoom';

describe('synced photo zoom', () => {
  it('zooming on the centre keeps it centred', () => {
    expect(zoomAt(NO_ZOOM, 2)).toEqual({ s: 2, x: 0, y: 0 });
  });

  it('keeps the point under the fingers in place', () => {
    const f = { x: 0.3, y: -0.2 };
    const z = zoomAt(NO_ZOOM, 2, f.x, f.y);
    // The photo point that was under f (p = f at scale 1) is still under f: s·p + t = f.
    expect(z.s * f.x + z.x).toBeCloseTo(f.x);
    expect(z.s * f.y + z.y).toBeCloseTo(f.y);
  });

  it('never shows empty edges', () => {
    expect(panBy({ s: 2, x: 0, y: 0 }, 5, -5)).toEqual({ s: 2, x: 0.5, y: -0.5 });
    expect(panBy(NO_ZOOM, 0.2, 0.2)).toEqual(NO_ZOOM);
  });

  it('stays between whole photo and the maximum', () => {
    expect(zoomAt({ s: 2, x: 0.4, y: 0 }, 0.5)).toEqual(NO_ZOOM);
    expect(clampZoom({ s: 20, x: 0, y: 0 }).s).toBe(MAX_ZOOM);
  });
});
