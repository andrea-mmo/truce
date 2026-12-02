import { weeklyReply, type WeekScores } from './weekly';

const w = (week: number, comedones: number | null, jaw: number | null, irritation: number | null): WeekScores =>
  ({ week, comedones, jaw, irritation });

describe('weeklyReply (REGLAS.md → H, R10)', () => {
  it('no scores → only confirms it was saved', () => {
    expect(weeklyReply(w(2, null, null, null), [])).toEqual([{ id: 'noScores', ruleId: 'H1', severity: 'info' }]);
  });

  it('first scored week → nothing to compare yet', () => {
    expect(weeklyReply(w(1, 3, 2, 0), []).map((r) => r.id)).toEqual(['firstWeek']);
  });

  it('compares each score with the closest earlier scored week', () => {
    const all = [w(1, 4, 3, 1), w(2, null, null, null), w(3, 2, 3, 1)];
    const [r] = weeklyReply(all[2], all);
    expect(r).toMatchObject({ id: 'compare', previousWeek: 1 });
    expect(r.changes).toEqual([
      { key: 'comedones', from: 4, to: 2 },
      { key: 'jaw', from: 3, to: 3 },
      { key: 'irritation', from: 1, to: 1 },
    ]);
  });

  it('skips a score missing in either week', () => {
    const all = [w(1, 4, null, 1), w(2, 3, 2, null)];
    expect(weeklyReply(all[1], all)[0].changes).toEqual([{ key: 'comedones', from: 4, to: 3 }]);
  });

  it('ignores later weeks when editing an older one', () => {
    const all = [w(1, 4, 3, 1), w(2, 2, 2, 0)];
    expect(weeklyReply(all[0], all).map((r) => r.id)).toEqual(['firstWeek']);
  });

  it('R10: irritation 3 or more → warning first', () => {
    const all = [w(1, 2, 2, 1), w(2, 2, 2, 3)];
    expect(weeklyReply(all[1], all).map((r) => [r.id, r.ruleId, r.severity])).toEqual([
      ['irritation', 'R10', 'warn'],
      ['compare', 'H1', 'info'],
    ]);
  });

  it('R10: two weeks in a row → lower the frequency', () => {
    const all = [w(1, 2, 2, 4), w(2, 2, 2, 3)];
    expect(weeklyReply(all[1], all)[0].id).toBe('irritationRepeated');
  });

  it('R10 repeat needs the week right before, not an older one', () => {
    const all = [w(1, 2, 2, 4), w(3, 2, 2, 3)];
    expect(weeklyReply(all[1], all)[0].id).toBe('irritation');
  });
});
