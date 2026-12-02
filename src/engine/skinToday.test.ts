import { computeTips, diaryReply, isIrritationActive, parseYmd, buildPhases, skinCalmOn, treatmentAdvice, type DiaryDay, type PlanState } from './index';

// F10 + R10 "newest data wins" (REGLAS.md, 26-11-2026).
const START = '2026-11-16'; // Monday, week 1
const date = parseYmd('2026-11-26'); // Thursday, week 2
const day = (...tags: DiaryDay['tags']): DiaryDay => ({ date: '2026-11-26', tags });
const plan: PlanState = { settings: { start: START, climb: [2, 6], ret: null, gly: [3, 0] }, reintro: {}, resetVerdict: null };
const tipIds = (diary: DiaryDay[], logs: { week: number; irritation: number | null }[]) =>
  computeTips({ phases: buildPhases(['snail']), state: plan, week: 2, dow: 4, today: date, logs, diary }).map((t) => t.id);

describe('skin today (F10) and the newest irritation score (R10)', () => {
  it('a calm week ends last week’s warning; an unscored week keeps it', () => {
    expect(isIrritationActive([{ week: 1, irritation: 4 }], 2)).toBe(true);
    expect(isIrritationActive([{ week: 1, irritation: 4 }, { week: 2, irritation: null }], 2)).toBe(true);
    expect(isIrritationActive([{ week: 1, irritation: 4 }, { week: 2, irritation: 1 }], 2)).toBe(false);
    expect(isIrritationActive([{ week: 2, irritation: 3 }], 2)).toBe(true);
  });

  it('"Bien" today lifts the weekly R10 skip for tonight', () => {
    const logs = [{ week: 2, irritation: 3 }];
    expect(treatmentAdvice({ date, week: 2, logs, diary: [] })).toEqual({ kind: 'skip', ruleId: 'R10' });
    expect(treatmentAdvice({ date, week: 2, logs, diary: [day('skinCalm')] })).toBeNull();
    expect(tipIds([day('skinCalm')], logs)).not.toContain('irritationTonight');
    expect(tipIds([], logs)).toContain('irritationTonight');
  });

  it('"Bien" another day does not count, and stinging always wins', () => {
    const logs = [{ week: 2, irritation: 3 }];
    const yesterday: DiaryDay = { date: '2026-11-25', tags: ['skinCalm'] };
    expect(treatmentAdvice({ date, week: 2, logs, diary: [yesterday] })).toEqual({ kind: 'skip', ruleId: 'R10' });
    expect(skinCalmOn([day('skinCalm', 'stinging')], date)).toBe(false);
    expect(treatmentAdvice({ date, week: 2, logs: [], diary: [day('skinCalm', 'stinging')] })).toEqual({ kind: 'skip', ruleId: 'F1' });
  });

  it('two irritated weeks in a row still ask to lower the frequency', () => {
    expect(tipIds([day('skinCalm')], [{ week: 1, irritation: 3 }, { week: 2, irritation: 4 }])).toContain('irritationLowerFreq');
  });

  it('the diary acknowledges "Bien"', () => {
    expect(diaryReply(['skinCalm']).map((r) => r.id)).toEqual(['skinCalm']);
    expect(diaryReply(['skinCalm', 'stinging']).map((r) => r.id)).toEqual(['stinging']);
  });

  it('"Seca o tirante" (F11) and "Frío o calefacción" (F6) are only recorded', () => {
    const logs = [{ week: 2, irritation: 3 }];
    // Dry is not "Bien": the weekly R10 skip stays.
    expect(skinCalmOn([day('skinDry')], date)).toBe(false);
    expect(treatmentAdvice({ date, week: 2, logs, diary: [day('skinDry', 'cold')] })).toEqual({ kind: 'skip', ruleId: 'R10' });
    expect(treatmentAdvice({ date, week: 2, logs: [], diary: [day('skinDry', 'cold')] })).toBeNull();
    expect(tipIds([day('skinDry', 'cold')], [])).toEqual(tipIds([], []));
    expect(diaryReply(['skinDry', 'cold']).map((r) => r.id)).toEqual(['logged']);
  });
});
