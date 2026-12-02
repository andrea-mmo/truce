import { addDays, buildPhases, checkInWeek, checkInWeekDays, toYmd, computeTips, dow, parseYmd, treatmentAdvice } from './index';

// Weekly check-in runs Monday–Sunday (REGLAS.md → H, 26-11-2026).
const d = (ymd: string) => parseYmd(ymd);

describe('check-in week (Monday–Sunday)', () => {
  it('a Monday start: same as the plan weeks', () => {
    expect(checkInWeek('2026-11-23', d('2026-11-23'))).toBe(1);
    expect(checkInWeek('2026-11-23', d('2026-11-29'))).toBe(1); // Sunday closes week 1
    expect(checkInWeek('2026-11-23', d('2026-11-30'))).toBe(2);
  });

  it('a Thursday or earlier start: that week is week 1', () => {
    expect(checkInWeek('2026-11-26', d('2026-11-26'))).toBe(1);
    expect(checkInWeek('2026-11-26', d('2026-11-29'))).toBe(1);
    expect(checkInWeek('2026-11-26', d('2026-11-30'))).toBe(2);
  });

  it('a Friday–Sunday start: those days join the next full week', () => {
    for (const start of ['2026-11-20', '2026-11-21', '2026-11-22']) {
      expect(checkInWeek(start, d(start))).toBe(1);
      expect(checkInWeek(start, d('2026-11-29'))).toBe(1);
      expect(checkInWeek(start, d('2026-11-30'))).toBe(2);
    }
  });

  it('0 before the plan starts', () => {
    expect(checkInWeek('2026-11-23', d('2026-11-22'))).toBe(0);
  });

  it('Sunday asks to score the week that ends that day, and R10 reads that week', () => {
    // Saturday start: plan week 2 begins on Saturday 28, but Sunday 29 still closes check-in week 1.
    const start = '2026-11-21';
    const state = { settings: { start, climb: [2, 6] as (0 | 1 | 2 | 3 | 4 | 5 | 6)[], ret: null, gly: [3, 0] as (0 | 1 | 2 | 3 | 4 | 5 | 6)[] }, reintro: {}, resetVerdict: null };
    const sunday = d('2026-11-29');
    const tips = (logs: { week: number; irritation: number | null }[]) =>
      computeTips({ phases: buildPhases(['snail']), state, week: 2, dow: dow(sunday), today: sunday, logs }).map((t) => t.id);
    expect(tips([])).toContain('weeklyCheckIn');
    expect(tips([{ week: 1, irritation: 1 }])).not.toContain('weeklyCheckIn');
    expect(tips([{ week: 1, irritation: 3 }])).toContain('irritationTonight');
    const monday = addDays(sunday, 1);
    expect(treatmentAdvice({ date: monday, week: checkInWeek(start, monday), logs: [{ week: 1, irritation: 3 }, { week: 2, irritation: 0 }], diary: [] })).toBeNull();
  });
});

describe('check-in week days', () => {
  const span = (start: string, w: number) => { const r = checkInWeekDays(start, w); return [toYmd(r.from), toYmd(r.to)]; };
  it('Monday to Sunday', () => {
    expect(span('2026-11-23', 1)).toEqual(['2026-11-23', '2026-11-29']);
    expect(span('2026-11-23', 2)).toEqual(['2026-11-30', '2026-12-06']);
  });
  it('week 1 takes the plan days before its Monday', () => {
    // Started on a Saturday: week 1 runs from that Saturday to the next Sunday.
    expect(span('2026-11-21', 1)).toEqual(['2026-11-21', '2026-11-29']);
    expect(span('2026-11-21', 2)).toEqual(['2026-11-30', '2026-12-06']);
  });
  it('agrees with checkInWeek on every day', () => {
    for (let i = 0; i < 40; i++) {
      const day = addDays(parseYmd('2026-11-21'), i);
      const { from, to } = checkInWeekDays('2026-11-21', checkInWeek('2026-11-21', day));
      expect(day >= from && day <= to).toBe(true);
    }
  });
});
