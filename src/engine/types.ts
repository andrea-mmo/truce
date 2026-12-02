import type { LedSettings } from './led';

/** Day of week as returned by Date#getDay(): 0 = Sunday … 6 = Saturday. */
export type Dow = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Night treatment (step 3 of the PM routine). One strong active per night (rule R1). */
export type Treatment = 'az' | 'bha' | 'ret';

/** Products that are paused during the reset and reintroduced one at a time (D4). */
/** A product in the reintroduction queue, as `p<productId>` (see productKey). */
export type TrialId = string;
export type TrialResult = 'ok' | 'bad';
export type ResetVerdict = 'better' | 'same' | null;

export type TriageId = 'T1' | 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7';

export interface Settings {
  /** Reset start date, YYYY-MM-DD (local). */
  start: string;
  /** Climbing days → BHA those nights (R9). Kept equal to the climbing row of `sports`. */
  climb: Dow[];
  /** Fixed sports and their weekdays (Ajustes). Undefined in older settings: only `climb` existed. */
  sports?: { id: string; days: Dow[] }[];
  /** Day the fixed sports were first set (YYYY-MM-DD): the diary is pre-filled from then on. */
  sportsSince?: string;
  /** Retinol nights chosen by hand; null = automatic ramp-up (R6). */
  ret: Dow[] | null;
  /** Glycolic toner mornings (from its trial onwards). Max 2. */
  gly: Dow[];
  /** T4 (pregnancy, trying, breastfeeding): no retinoid nights at all. Set from the profile. */
  retinoidPaused?: boolean;
  /** R11: LED mask programs in the chosen order. Undefined = not chosen yet. */
  led?: LedSettings;
  /** Sunday reminder on Today to take the weekly photo. Opt-in: undefined = off. */
  photoReminder?: boolean;
}

export interface PlanState {
  settings: Settings;
  reintro: Record<TrialId, TrialResult>;
  resetVerdict: ResetVerdict;
}

export type PhaseId = 'reset' | TrialId | 'keep';

export interface Phase {
  id: PhaseId;
  /** First week (inclusive, 1-based). */
  from: number;
  /** Last week (inclusive). */
  to: number;
}
