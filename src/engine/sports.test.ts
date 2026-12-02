import { addDays, computeBanners, diaryReply, parseYmd, sportCounts, sportsOn, toYmd, treatmentFor, withDiaryClimbs, type DiaryDay, type Settings } from './index';
import { buildPhases } from './index';

// Wednesday 25-11-2026; the week starts on Monday 23.
const wed = parseYmd('2026-11-25');
const day = (date: string, sports?: string[], ...extra: DiaryDay['tags']): DiaryDay =>
  ({ date, tags: sports ? ['sport', ...extra] : extra, ...(sports ? { sports } : {}) });
const settings = (climb: Settings['climb'] = []): Settings => ({ start: '2026-11-21', climb, ret: null, gly: [] });

describe('sports in the diary (REGLAS F8)', () => {
  it('sportsOn only counts with the sport tag', () => {
    expect(sportsOn([day('2026-11-25', ['gym', 'climbing'])], wed, 0)).toEqual(['gym', 'climbing']);
    expect(sportsOn([{ date: '2026-11-25', tags: [], sports: ['climbing'] }], wed, 0)).toEqual([]);
  });

  it('climbing marked today → BHA tonight, even on a retinol night (R2)', () => {
    const s = withDiaryClimbs(settings(), [day('2026-11-25', ['climbing'])], wed);
    expect(treatmentFor(s, 3, 1)).toBe('bha');
    // Thursday is the automatic retinol night; climbing that day wins.
    const thu = parseYmd('2026-11-26');
    expect(treatmentFor(withDiaryClimbs(settings(), [day('2026-11-26', ['climbing'])], thu), 4, 1)).toBe('bha');
    expect(treatmentFor(settings(), 4, 1)).toBe('ret');
  });

  it('other sports, custom ones included, do not change the treatment', () => {
    const s0 = settings();
    expect(withDiaryClimbs(s0, [day('2026-11-25', ['gym', 'running', 'c:Pádel'])], wed)).toBe(s0);
  });

  it('only the current week up to the viewed day; fixed days are kept', () => {
    const diary = [day('2026-11-22', ['climbing']), day('2026-11-24', ['climbing']), day('2026-11-27', ['climbing'])];
    // Sunday 22 is last week; Friday 27 is in the future → only Tuesday is added.
    expect(withDiaryClimbs(settings([6]), diary, wed).climb).toEqual([6, 2]);
    // Already a fixed climbing day → nothing changes.
    const fixed = settings([3]);
    expect(withDiaryClimbs(fixed, [day('2026-11-25', ['climbing'])], wed)).toBe(fixed);
  });

  it('climbing day from the diary shows the climbing banner', () => {
    const s = withDiaryClimbs(settings(), [day('2026-11-25', ['climbing'])], wed);
    const b = computeBanners({ phases: buildPhases([]), state: { settings: s, reintro: {}, resetVerdict: null }, week: 1, dow: 3, today: wed, triage: [], viewingPast: false, profile: 'ok' });
    expect(b.map((x) => x.kind)).toContain('climbDay');
  });

  it('reply: any sport → R9; climbing → BHA line unless it stings (F1 wins)', () => {
    expect(diaryReply(['sport'], ['c:Pádel']).map((r) => r.id)).toEqual(['sport']);
    expect(diaryReply(['sport'], ['climbing']).map((r) => [r.id, r.ruleId])).toEqual([['sport', 'F8'], ['climbing', 'R9']]);
    expect(diaryReply(['sport', 'stinging'], ['climbing']).map((r) => r.id)).toEqual(['stinging', 'sport']);
  });

  it('sportCounts: days per sport in the last 30 days', () => {
    const diary = [
      day('2026-11-25', ['climbing', 'gym']), day('2026-11-20', ['climbing']),
      day(toYmd(addDays(wed, -40)), ['climbing']), { date: '2026-11-19', tags: [], sports: ['gym'] },
    ];
    expect(sportCounts(diary, wed)).toEqual({ climbing: 2, gym: 1 });
  });
});
