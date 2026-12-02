/**
 * Reply shown under a saved weekly follow-up (docs/REGLAS.md → H).
 * Deterministic: R10 from the irritation score, and a plain comparison
 * with the previous scored week. It never says that something "works".
 */
import { IRRITATION_LIMIT } from './tips';

export const WEEKLY_SCORES = ['comedones', 'jaw', 'irritation'] as const;
export type WeeklyScore = (typeof WEEKLY_SCORES)[number];

export interface WeekScores {
  week: number;
  comedones: number | null;
  jaw: number | null;
  irritation: number | null;
}

export interface ScoreChange {
  key: WeeklyScore;
  from: number;
  to: number;
}

export type WeeklyReplyId =
  | 'irritationRepeated' // R10, this week and the one before
  | 'irritation'         // R10
  | 'compare'            // H1: scores against the previous scored week
  | 'firstWeek'          // H1: nothing to compare with yet
  | 'noScores';          // saved without any score

export interface WeeklyReply {
  id: WeeklyReplyId;
  ruleId: string;
  severity: 'warn' | 'info';
  /** For 'compare': the week compared with and each score in both weeks. */
  previousWeek?: number;
  changes?: ScoreChange[];
}

const hasScore = (l: WeekScores) => WEEKLY_SCORES.some((k) => l[k] !== null && l[k] !== undefined);
const irritated = (l: WeekScores | undefined) => (l?.irritation ?? -1) >= IRRITATION_LIMIT;

export function weeklyReply(log: WeekScores, all: WeekScores[]): WeeklyReply[] {
  const out: WeeklyReply[] = [];
  if (!hasScore(log)) return [{ id: 'noScores', ruleId: 'H1', severity: 'info' }];

  // R10: same thresholds as the tips (this week and the week right before).
  if (irritated(log)) {
    const before = all.find((l) => l.week === log.week - 1);
    out.push(irritated(before)
      ? { id: 'irritationRepeated', ruleId: 'R10', severity: 'warn' }
      : { id: 'irritation', ruleId: 'R10', severity: 'warn' });
  }

  // H1: compare with the closest earlier week that has scores.
  const prev = all
    .filter((l) => l.week < log.week && hasScore(l))
    .sort((a, b) => b.week - a.week)[0];
  const changes: ScoreChange[] = prev
    ? WEEKLY_SCORES.flatMap((key) => {
        const from = prev[key];
        const to = log[key];
        return from === null || from === undefined || to === null || to === undefined ? [] : [{ key, from, to }];
      })
    : [];
  if (prev && changes.length > 0) out.push({ id: 'compare', ruleId: 'H1', severity: 'info', previousWeek: prev.week, changes });
  else out.push({ id: 'firstWeek', ruleId: 'H1', severity: 'info' });
  return out;
}
