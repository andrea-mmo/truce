import { diaryReply } from './index';

const ids = (...tags: Parameters<typeof diaryReply>[0]) => diaryReply(tags).map((r) => [r.id, r.ruleId]);

describe('diary reply (REGLAS F)', () => {
  it('no tags → only confirms it was saved', () => {
    expect(ids()).toEqual([['noTags', 'F']]);
  });

  it('F7: skin better → recorded and acknowledged, no other advice', () => {
    expect(ids('skinBetter')).toEqual([['skinBetter', 'F7']]);
  });

  it('F6 record-only tags → one "logged" line, however many', () => {
    expect(ids('period', 'badSleep', 'stress')).toEqual([['logged', 'F6']]);
  });

  it('warning signs always come first', () => {
    const r = diaryReply(['makeup', 'warningSigns', 'stinging']);
    expect(r[0]).toEqual({ id: 'warningSigns', ruleId: 'F5', severity: 'alarm' });
    expect(r.map((x) => x.id)).toEqual(['warningSigns', 'stinging', 'makeup']);
  });

  it('one line per advice tag, F1–F4', () => {
    expect(ids('stinging', 'picked', 'newProduct', 'makeup')).toEqual([
      ['stinging', 'F1'], ['picked', 'F2'], ['newProduct', 'F3'], ['makeup', 'F4'],
    ]);
  });

  it('F8: sport → R9 reminder', () => {
    expect(ids('sport')).toEqual([['sport', 'F8']]);
  });

  it('is deterministic', () => {
    expect(diaryReply(['skinBetter', 'makeup'])).toEqual(diaryReply(['makeup', 'skinBetter']));
  });
});
