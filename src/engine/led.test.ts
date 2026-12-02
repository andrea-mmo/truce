import { ledProgramsFor, ledTonight, parseYmd } from './index';

// R11 · LED programs in 8-week cycles (Shark CryoGlow product page).
const since = '2026-11-30'; // Monday
const on = (ymd: string) => parseYmd(ymd);

describe('LED programs (R11)', () => {
  it('nothing chosen → no program (the step asks to choose in ⚙)', () => {
    expect(ledTonight(undefined, on(since))).toBeNull();
    expect(ledTonight({ order: [], since }, on(since))).toBeNull();
  });

  it('8 weeks of the first program, 8 of the second, then Skin Sustain', () => {
    const led = { order: ['clearing', 'aging'] as const, since };
    const at = (ymd: string) => ledTonight({ ...led, order: [...led.order] }, on(ymd));
    expect(at('2026-11-30')).toEqual({ mode: 'clearing', week: 1 });
    expect(at('2027-01-24')).toEqual({ mode: 'clearing', week: 8 }); // day 55
    expect(at('2027-01-25')).toEqual({ mode: 'aging', week: 1 });    // day 56
    expect(at('2027-03-21')).toEqual({ mode: 'aging', week: 8 });
    expect(at('2027-03-22')).toEqual({ mode: 'sustain', week: null });
  });

  it('a single program goes straight to Skin Sustain after 8 weeks', () => {
    expect(ledTonight({ order: ['aging'], since }, on('2027-01-24'))).toEqual({ mode: 'aging', week: 8 });
    expect(ledTonight({ order: ['aging'], since }, on('2027-01-25'))).toEqual({ mode: 'sustain', week: null });
  });

  it('before the start date it shows the first program, week 1', () => {
    expect(ledTonight({ order: ['aging', 'clearing'], since }, on('2026-11-28'))).toEqual({ mode: 'aging', week: 1 });
  });

  it('the profile only says which programs Shark describes for each concern', () => {
    expect(ledProgramsFor(['pimples', 'wrinkles'])).toEqual(['clearing', 'aging']);
    expect(ledProgramsFor(['comedones'])).toEqual(['clearing']);
    expect(ledProgramsFor(['redness'])).toEqual(['clearing']);
    expect(ledProgramsFor(['wrinkles'])).toEqual(['aging']);
    expect(ledProgramsFor(['spots', 'pores'])).toEqual([]);
  });
});
