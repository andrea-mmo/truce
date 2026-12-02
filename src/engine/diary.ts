import { addDays, dow, mondayOf, parseYmd, toYmd } from './dates';
import type { Dow, Settings, TriageId } from './types';

/** Fixed diary tags (REGLAS.md → F). Free text is never analysed. */
export type DiaryTag =
  | 'skinBetter'    // F7 Mi piel va mejor (registro)
  | 'stinging'      // F1 Pica o arde (piel hoy: irritada)
  | 'skinCalm'      // F10 Piel hoy: bien → manda sobre el R10 semanal esa noche
  | 'skinDry'       // F11 Piel hoy: seca o tirante (registro)
  | 'picked'        // F2 Me he apretado granos
  | 'newProduct'    // F3 Producto nuevo
  | 'makeup'        // F4 Me he maquillado
  | 'sport'         // F8 He hecho deporte → R9
  | 'warningSigns'  // F5 Dolor, calor, pus o fiebre → T7
  | 'breakout'      // F6 (registro)
  | 'period'        // F6
  | 'badSleep'      // F6
  | 'stress'        // F6
  | 'cold'          // F6 Frío o calefacción
  | 'supplement';   // F6 Empecé un suplemento

export const DIARY_TAGS: DiaryTag[] = [
  'skinCalm', 'skinDry', 'stinging', 'skinBetter', 'breakout', 'picked', 'makeup', 'sport', 'newProduct', 'supplement', 'period', 'badSleep', 'stress', 'cold', 'warningSigns',
];

/** F10/F11: the daily "¿Cómo notas la piel hoy?" question. Only one answer per day. */
export const SKIN_TODAY_TAGS = ['skinCalm', 'skinDry', 'stinging'] as const satisfies readonly DiaryTag[];
export const isSkinTodayTag = (t: DiaryTag) => (SKIN_TODAY_TAGS as readonly DiaryTag[]).includes(t);

/** F10: she says her skin is fine today (and didn't also mark stinging). */
export const skinCalmOn = (diary: DiaryDay[], date: Date) => {
  const tags = tagsOn(diary, date, 0);
  return tags.includes('skinCalm') && !tags.includes('stinging');
};

export interface DiaryDay {
  date: string;
  tags: DiaryTag[];
  /** With the 'sport' tag (F8): which sports. Built-in ids or custom names ("c:Pádel"). */
  sports?: string[];
  /** F9: how much she sweated, with the 'sport' tag. Only recorded, for patterns. */
  sweat?: Sweat;
}

/** F9: 1 = a little, 2 = normal, 3 = a lot. */
export const SWEAT_LEVELS = [1, 2, 3] as const;
export type Sweat = (typeof SWEAT_LEVELS)[number];

/** A sport done on fixed weekdays (Ajustes → Mis deportes fijos). */
export interface FixedSport {
  id: string;
  days: Dow[];
}

/** Sports offered under F8. Only climbing changes the plan (BHA that night). */
export const BUILTIN_SPORTS = ['gym', 'climbing', 'running', 'swimming', 'hiking'] as const;
export type BuiltinSport = (typeof BUILTIN_SPORTS)[number];
export const CUSTOM_SPORT_PREFIX = 'c:';
export const customSportId = (name: string) => CUSTOM_SPORT_PREFIX + name.trim();
export const isBuiltinSport = (id: string): id is BuiltinSport => (BUILTIN_SPORTS as readonly string[]).includes(id);

/** Sports of a given day; empty unless the 'sport' tag is on. */
export function sportsOn(diary: DiaryDay[], today: Date, offset: number): string[] {
  const key = toYmd(addDays(today, offset));
  const d = diary.find((x) => x.date === key);
  return d?.tags.includes('sport') ? d.sports ?? [] : [];
}

/**
 * Fixed sports from the settings. Older settings only had climbing days.
 */
export function fixedSports(settings: Settings): FixedSport[] {
  if (settings.sports) return settings.sports;
  return settings.climb.length ? [{ id: 'climbing', days: settings.climb }] : [];
}

/** Climbing days of a fixed-sports list (they keep driving the BHA nights). */
export const climbDaysOf = (list: FixedSport[]): Dow[] => list.find((f) => f.id === 'climbing')?.days ?? [];

/** All weekdays with some fixed sport (R9). */
export const fixedSportDays = (list: FixedSport[]): Dow[] => [...new Set(list.flatMap((f) => f.days))];

/**
 * Fixed sports that pre-fill a diary day: only from the day they were set
 * (`sportsSince`) and never in the future.
 */
export function fixedSportsOn(settings: Settings, date: Date, today: Date): string[] {
  const ymd = toYmd(date);
  if (!settings.sportsSince || ymd < settings.sportsSince || ymd > toYmd(today)) return [];
  return fixedSports(settings).filter((f) => f.days.includes(dow(date))).map((f) => f.id);
}

/**
 * A diary day as the app shows it: on a fixed-sport day where she hasn't
 * decided anything about sport yet (`sports` undefined), it comes marked.
 */
export function withFixedSportsDay(day: DiaryDay | undefined, date: Date, settings: Settings, today: Date): DiaryDay | undefined {
  if (day?.sports !== undefined) return day;
  const ids = fixedSportsOn(settings, date, today);
  if (!ids.length) return day;
  const base = day ?? { date: toYmd(date), tags: [] };
  return { ...base, tags: base.tags.includes('sport') ? base.tags : [...base.tags, 'sport'], sports: ids };
}

/** The whole diary with fixed sports filled in, from `sportsSince` to today. */
export function withFixedSports(diary: DiaryDay[], settings: Settings, today: Date): DiaryDay[] {
  if (!settings.sportsSince || !fixedSports(settings).length) return diary;
  const byDate = new Map(diary.map((d) => [d.date, d]));
  for (let d = parseYmd(settings.sportsSince); toYmd(d) <= toYmd(today); d = addDays(d, 1)) {
    const eff = withFixedSportsDay(byDate.get(toYmd(d)), d, settings, today);
    if (eff) byDate.set(eff.date, eff);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * F8 + R9: a day marked as climbing counts as a climbing day for the plan
 * (BHA that night, climbing banner). Only days of the same Monday–Sunday week
 * up to `date`, so the week strip never repeats them in later weeks.
 * A fixed climbing day she marked without climbing loses its BHA night.
 * Returns the same object when nothing changes.
 */
export function withDiaryClimbs(settings: Settings, diary: DiaryDay[], date: Date): Settings {
  const monday = mondayOf(date);
  const extra: Dow[] = [];
  const skipped: Dow[] = [];
  for (let d = new Date(monday); toYmd(d) <= toYmd(date); d = addDays(d, 1)) {
    const day = dow(d);
    const entry = diary.find((x) => x.date === toYmd(d));
    const climbed = sportsOn(diary, d, 0).includes('climbing');
    if (!settings.climb.includes(day) && climbed) extra.push(day);
    // A fixed climbing day she marked without climbing (sports decided) → no BHA that night.
    if (settings.climb.includes(day) && entry?.sports !== undefined && !climbed) skipped.push(day);
  }
  if (!extra.length && !skipped.length) return settings;
  return { ...settings, climb: [...settings.climb.filter((x) => !skipped.includes(x)), ...extra] };
}

/** Tags of a given day (date offset from today: 0 = today, -1 = yesterday). */
export function tagsOn(diary: DiaryDay[], today: Date, offset: number): DiaryTag[] {
  const key = toYmd(addDays(today, offset));
  return diary.find((d) => d.date === key)?.tags ?? [];
}

/** F5: warning signs marked today or in the 2 previous days → T7. */
export const WARNING_DAYS = 3;

export function diaryTriage(diary: DiaryDay[], today: Date): TriageId[] {
  for (let i = 0; i < WARNING_DAYS; i++) {
    if (tagsOn(diary, today, -i).includes('warningSigns')) return ['T7'];
  }
  return [];
}

/** How many days each tag was marked in the last `days` days (for patterns). */
export function tagCounts(diary: DiaryDay[], today: Date, days = 30): Partial<Record<DiaryTag, number>> {
  const from = toYmd(addDays(today, -(days - 1)));
  const to = toYmd(today);
  const out: Partial<Record<DiaryTag, number>> = {};
  for (const d of diary) {
    if (d.date < from || d.date > to) continue;
    for (const t of new Set(d.tags)) out[t] = (out[t] ?? 0) + 1;
  }
  return out;
}

/**
 * Reply shown under a saved diary entry. Built only from the day's tags
 * (REGLAS.md → F; free text is never analysed). Warnings first.
 */
export type DiaryReplyId =
  | 'warningSigns'   // F5 → T7
  | 'stinging'       // F1
  | 'picked'         // F2
  | 'newProduct'     // F3
  | 'makeup'         // F4
  | 'sport'          // F8 → R9
  | 'climbing'       // F8 climbing → BHA tonight
  | 'skinBetter'     // F7
  | 'skinCalm'       // F10
  | 'logged'         // F6: only recorded, for patterns
  | 'noTags';        // nothing marked

export interface DiaryReply {
  id: DiaryReplyId;
  ruleId: string;
  severity: 'alarm' | 'warn' | 'info';
}

const RECORD_ONLY: DiaryTag[] = ['skinDry', 'breakout', 'period', 'badSleep', 'stress', 'cold', 'supplement'];

export function diaryReply(tags: DiaryTag[], sports: string[] = []): DiaryReply[] {
  const has = (t: DiaryTag) => tags.includes(t);
  const out: DiaryReply[] = [];
  if (has('warningSigns')) out.push({ id: 'warningSigns', ruleId: 'F5', severity: 'alarm' });
  if (has('stinging')) out.push({ id: 'stinging', ruleId: 'F1', severity: 'warn' });
  if (has('picked')) out.push({ id: 'picked', ruleId: 'F2', severity: 'warn' });
  if (has('newProduct')) out.push({ id: 'newProduct', ruleId: 'F3', severity: 'info' });
  if (has('makeup')) out.push({ id: 'makeup', ruleId: 'F4', severity: 'info' });
  if (has('sport')) out.push({ id: 'sport', ruleId: 'F8', severity: 'info' });
  // Stinging wins: no treatment tonight (F1), so no BHA line.
  if (has('sport') && sports.includes('climbing') && !has('stinging')) out.push({ id: 'climbing', ruleId: 'R9', severity: 'info' });
  if (has('skinCalm') && !has('stinging')) out.push({ id: 'skinCalm', ruleId: 'F10', severity: 'info' });
  if (has('skinBetter')) out.push({ id: 'skinBetter', ruleId: 'F7', severity: 'info' });
  if (RECORD_ONLY.some(has)) out.push({ id: 'logged', ruleId: 'F6', severity: 'info' });
  if (out.length === 0) out.push({ id: 'noTags', ruleId: 'F', severity: 'info' });
  return out;
}

/** F9: days at each sweat level in the last `days` days (with the sport tag). */
export function sweatCounts(diary: DiaryDay[], today: Date, days = 30): Partial<Record<Sweat, number>> {
  const from = toYmd(addDays(today, -(days - 1)));
  const to = toYmd(today);
  const out: Partial<Record<Sweat, number>> = {};
  for (const d of diary) {
    if (d.date < from || d.date > to || !d.tags.includes('sport') || !d.sweat) continue;
    out[d.sweat] = (out[d.sweat] ?? 0) + 1;
  }
  return out;
}

/** How many days each sport was marked in the last `days` days (for patterns). */
export function sportCounts(diary: DiaryDay[], today: Date, days = 30): Record<string, number> {
  const from = toYmd(addDays(today, -(days - 1)));
  const to = toYmd(today);
  const out: Record<string, number> = {};
  for (const d of diary) {
    if (d.date < from || d.date > to || !d.tags.includes('sport')) continue;
    for (const s of new Set(d.sports ?? [])) out[s] = (out[s] ?? 0) + 1;
  }
  return out;
}
