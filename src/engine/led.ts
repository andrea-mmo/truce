import { dayIndex } from './dates';
import type { Concern } from './profile';

/**
 * R11 · LED mask programs (Shark CryoGlow). Source: SharkNinja product page
 * (FW312): Skin Clearing "to reduce acne & redness", 8 min; Better Aging
 * "aimed at minimizing fine lines", 6 min; Skin Sustain "to brighten and
 * maintain results after an 8-week cycle", 4 min. Studies: 1 session a day.
 * The app never picks the order: the person does (Ajustes).
 */
export type LedProgram = 'clearing' | 'aging';
export type LedMode = LedProgram | 'sustain';

export const LED_PROGRAMS: LedProgram[] = ['clearing', 'aging'];
export const LED_MINUTES: Record<LedMode, number> = { clearing: 8, aging: 6, sustain: 4 };
/** One program a day for 8 weeks, then the next one, then Skin Sustain. */
export const LED_CYCLE_WEEKS = 8;

export interface LedSettings {
  /** Programs in the order the person chose (1 or 2, no repeats). */
  order: LedProgram[];
  /** Day the first cycle started (YYYY-MM-DD). */
  since: string;
}

/** Which programs Shark describes for the concerns marked in the profile. */
export function ledProgramsFor(concerns: Concern[]): LedProgram[] {
  const out: LedProgram[] = [];
  if (concerns.some((c) => c === 'pimples' || c === 'comedones' || c === 'redness')) out.push('clearing');
  if (concerns.includes('wrinkles')) out.push('aging');
  return out;
}

export interface LedTonight {
  mode: LedMode;
  /** Week of the current 8-week cycle (1–8); null once in Skin Sustain. */
  week: number | null;
}

/** Tonight's program, or null if no order has been chosen yet. */
export function ledTonight(led: LedSettings | undefined, date: Date): LedTonight | null {
  const order = (led?.order ?? []).filter((p, i, a) => LED_PROGRAMS.includes(p) && a.indexOf(p) === i);
  if (!led || order.length === 0) return null;
  const day = Math.max(dayIndex(led.since, date), 0);
  const cycle = Math.floor(day / (LED_CYCLE_WEEKS * 7));
  if (cycle >= order.length) return { mode: 'sustain', week: null };
  return { mode: order[cycle], week: Math.floor((day % (LED_CYCLE_WEEKS * 7)) / 7) + 1 };
}
