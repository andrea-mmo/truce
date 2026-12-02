import { daysApart, defaultComparison, markPhoto, resolveComparison, sortPhotos, weeklyPhotoDue } from './index';

const p = (id: number, date: string, createdAt = id) => ({ id, date, createdAt });

describe('photo comparison', () => {
  it('needs at least two photos', () => {
    expect(defaultComparison([])).toBeNull();
    expect(defaultComparison([p(1, '2026-11-21')])).toBeNull();
  });

  it('first vs latest, whatever the insertion order', () => {
    const c = defaultComparison([p(3, '2027-01-10'), p(1, '2026-11-21'), p(2, '2026-12-05')]);
    expect(c?.before.id).toBe(1);
    expect(c?.after.id).toBe(3);
  });

  it('same day: ordered by time taken', () => {
    expect(sortPhotos([p(2, '2026-11-21', 20), p(1, '2026-11-21', 10)]).map((x) => x.id)).toEqual([1, 2]);
  });

  it('days apart', () => {
    expect(daysApart(p(1, '2026-11-21'), p(2, '2027-01-10'))).toBe(50);
    expect(daysApart(p(2, '2027-01-10'), p(1, '2026-11-21'))).toBe(50);
  });
});

describe('marking before / after', () => {
  const photos = [p(1, '2026-11-03'), p(2, '2026-11-24'), p(3, '2026-12-01')];

  it('uses the marked photos when they exist', () => {
    const c = resolveComparison(photos, { before: 2, after: 3 });
    expect([c?.before.id, c?.after.id]).toEqual([2, 3]);
  });

  it('falls back to first vs latest for a deleted or unset photo', () => {
    const c = resolveComparison(photos, { before: 99, after: null });
    expect([c?.before.id, c?.after.id]).toEqual([1, 3]);
  });

  it('never shows the same photo on both sides', () => {
    const c = resolveComparison(photos, { before: 3, after: null });
    expect(c?.before.id).toBe(3);
    expect(c?.after.id).toBe(2);
    const d = resolveComparison(photos, { before: null, after: 1 });
    expect(d?.after.id).toBe(1);
    expect(d?.before.id).toBe(2);
  });

  it('marking a photo keeps the other side', () => {
    expect(markPhoto({ before: photos[0], after: photos[2] }, 2, 'before')).toEqual({ before: 2, after: 3 });
  });

  it('marking the photo on the other side swaps them', () => {
    expect(markPhoto({ before: photos[0], after: photos[2] }, 3, 'before')).toEqual({ before: 3, after: 1 });
  });
});

describe('weekly photo reminder', () => {
  it('only on Sunday and only without a photo today', () => {
    expect(weeklyPhotoDue(new Date(2026, 10, 29), 0, true)).toBe(true); // Sunday
    expect(weeklyPhotoDue(new Date(2026, 10, 29), 1, true)).toBe(false);
    expect(weeklyPhotoDue(new Date(2026, 10, 30), 0, true)).toBe(false); // Monday
  });

  it('only if the person turned it on', () => {
    expect(weeklyPhotoDue(new Date(2026, 10, 29), 0, false)).toBe(false);
  });
});
