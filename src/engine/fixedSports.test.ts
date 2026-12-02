import {
  climbDaysOf, fixedSportDays, fixedSports, fixedSportsOn, sweatCounts, withDiaryClimbs, withFixedSports, withFixedSportsDay,
  type DiaryDay, type Settings,
} from './index';

// Wednesday 25 November 2026; Monday is the 23rd.
const today = new Date(2026, 10, 25);
const base: Settings = { start: '2026-11-01', climb: [3], ret: null, gly: [] };
const withSports: Settings = {
  ...base,
  sports: [{ id: 'gym', days: [1, 3, 5] }, { id: 'climbing', days: [3] }],
  sportsSince: '2026-11-23',
};

describe('fixed sports (Ajustes)', () => {
  it('older settings: only the climbing days', () => {
    expect(fixedSports(base)).toEqual([{ id: 'climbing', days: [3] }]);
    expect(fixedSports({ ...base, climb: [] })).toEqual([]);
  });

  it('climbing days and all sport days come from the list', () => {
    expect(climbDaysOf(withSports.sports!)).toEqual([3]);
    expect(fixedSportDays(withSports.sports!).sort()).toEqual([1, 3, 5]);
  });

  it('pre-fills only from sportsSince, up to today', () => {
    expect(fixedSportsOn(withSports, today, today)).toEqual(['gym', 'climbing']);
    expect(fixedSportsOn(withSports, new Date(2026, 10, 23), today)).toEqual(['gym']);
    expect(fixedSportsOn(withSports, new Date(2026, 10, 20), today)).toEqual([]); // before since
    expect(fixedSportsOn(withSports, new Date(2026, 10, 27), today)).toEqual([]); // future
    expect(fixedSportsOn(base, today, today)).toEqual([]); // never set
  });

  it('a day with nothing decided comes marked; her choice wins', () => {
    expect(withFixedSportsDay(undefined, today, withSports, today)).toEqual({ date: '2026-11-25', tags: ['sport'], sports: ['gym', 'climbing'] });
    const noteOnly: DiaryDay = { date: '2026-11-25', tags: ['makeup'] };
    expect(withFixedSportsDay(noteOnly, today, withSports, today)?.tags).toEqual(['makeup', 'sport']);
    const didNotGo: DiaryDay = { date: '2026-11-25', tags: [], sports: [] };
    expect(withFixedSportsDay(didNotGo, today, withSports, today)).toBe(didNotGo);
  });

  it('fills the whole diary from since to today', () => {
    const out = withFixedSports([{ date: '2026-11-24', tags: ['stress'] }], withSports, today);
    expect(out.map((d) => [d.date, d.sports ?? []])).toEqual([
      ['2026-11-23', ['gym']],
      ['2026-11-24', []],
      ['2026-11-25', ['gym', 'climbing']],
    ]);
  });

  it('a fixed climbing day marked without climbing loses its BHA night', () => {
    const diary: DiaryDay[] = [{ date: '2026-11-25', tags: ['sport'], sports: ['gym'] }];
    expect(withDiaryClimbs(withSports, diary, today).climb).toEqual([]);
    // Nothing decided → stays a climbing day.
    expect(withDiaryClimbs(withSports, [], today)).toBe(withSports);
  });

  it('F9: counts sweat levels on sport days', () => {
    const diary: DiaryDay[] = [
      { date: '2026-11-23', tags: ['sport'], sports: ['gym'], sweat: 3 },
      { date: '2026-11-24', tags: ['sport'], sports: ['running'], sweat: 3 },
      { date: '2026-11-25', tags: ['sport'], sports: ['climbing'], sweat: 1 },
      { date: '2026-11-22', tags: [], sweat: 2 }, // no sport tag → ignored
    ];
    expect(sweatCounts(diary, today)).toEqual({ 3: 2, 1: 1 });
  });
});
