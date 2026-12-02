import { daysBetween, parseYmd } from './dates';

export interface PhotoRef {
  id: number;
  date: string;
  createdAt: number;
}

/** Oldest first; same day by time taken. */
export function sortPhotos<T extends PhotoRef>(photos: T[]): T[] {
  return [...photos].sort((a, b) => (a.date === b.date ? a.createdAt - b.createdAt : a.date < b.date ? -1 : 1));
}

/** Default pair to compare: the first photo ever vs the latest one. */
export function defaultComparison<T extends PhotoRef>(photos: T[]): { before: T; after: T } | null {
  if (photos.length < 2) return null;
  const s = sortPhotos(photos);
  return { before: s[0], after: s[s.length - 1] };
}

/** Days between two photos, always positive. */
export function daysApart(a: PhotoRef, b: PhotoRef): number {
  return Math.abs(daysBetween(parseYmd(a.date), parseYmd(b.date)));
}

export type CompareSide = 'before' | 'after';
export interface ComparePick { before: number | null; after: number | null }

/** The pair actually shown: what the person marked, if those photos still exist,
 * otherwise the default (first vs latest). Never the same photo on both sides. */
export function resolveComparison<T extends PhotoRef>(photos: T[], pick: ComparePick): { before: T; after: T } | null {
  const def = defaultComparison(photos);
  if (!def) return null;
  const find = (id: number | null) => (id == null ? undefined : photos.find((p) => p.id === id));
  let before = find(pick.before) ?? def.before;
  let after = find(pick.after) ?? def.after;
  if (before.id === after.id) {
    // One side was marked and the other side's default is that same photo:
    // take the nearest other photo (latest for "after", earliest for "before").
    const rest = sortPhotos(photos).filter((p) => p.id !== before.id);
    if (find(pick.before)) after = rest[rest.length - 1];
    else before = rest[0];
  }
  return { before, after };
}

/** Marks a photo as before or after. Marking the photo that is on the other side swaps them. */
export function markPhoto(shown: { before: PhotoRef; after: PhotoRef }, id: number, side: CompareSide): ComparePick {
  const other: CompareSide = side === 'before' ? 'after' : 'before';
  const next: ComparePick = { before: shown.before.id, after: shown.after.id };
  if (next[other] === id) next[other] = next[side];
  next[side] = id;
  return next;
}

/** Sunday is check-in day: if the person asked for it, remind them to take the
 * weekly photo while there is none yet today. */
export function weeklyPhotoDue(today: Date, photosToday: number, wanted: boolean): boolean {
  return wanted && today.getDay() === 0 && photosToday === 0;
}
