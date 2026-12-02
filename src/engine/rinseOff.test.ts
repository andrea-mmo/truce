import db from '../data/ingredients.json';
import { analyze, analyzeRoutine, buildIndex, isMinorRinseOffExfoliant, proposeReset, readProduct, RINSE_OFF_FACTOR, type IngredientDb, type Product } from './index';

const index = buildIndex(db as IngredientDb);
const make = (id: number, category: Product['category'], inciText: string, usesPerWeek: number): Product => ({
  id, name: `p${id}`, brand: '', category, inciText, ingredientsConfirmed: true, declaredActives: [], usesPerWeek,
  status: 'active', am: true, pm: true, season: 'all', order: id, howTo: '', createdAt: 0, updatedAt: 0,
} as Product);
const a = (p: Product) => analyze(p, readProduct(p, index));

// COSRX Low pH Good Morning Gel Cleanser (label photo, 25-11-2026), shortened.
const COSRX = 'Water, Cocamidopropyl Betaine, Sodium Lauroyl Methyl Isethionate, Butylene Glycol, Allantoin, Betaine Salicylate, Citric Acid';

describe('R4 · rinse-off products count a quarter', () => {
  it('the same exfoliant weighs less in a cleanser than in a toner', () => {
    const toner = a(make(1, 'toner', COSRX, 7)).exfoliation;
    const cleanser = a(make(2, 'cleanser', COSRX, 7)).exfoliation;
    expect(toner).toBeGreaterThan(0);
    expect(cleanser).toBe(toner * RINSE_OFF_FACTOR);
  });

  it('a low-BHA cleanser twice a day no longer triggers R4 on its own', () => {
    const r = analyzeRoutine([a(make(1, 'cleanser', COSRX, 14))]);
    expect(r.find((f) => f.ruleId === 'R4')).toBeUndefined();
  });

  it('R7 still flags BHA in a cleanser plus a BHA treatment (REGLAS R7)', () => {
    const r = analyzeRoutine([a(make(1, 'cleanser', COSRX, 14)), a(make(2, 'treatment', 'Water, Salicylic Acid', 2))]);
    expect(r.find((f) => f.ruleId === 'R7')).toBeTruthy();
  });
});

describe('D2 · a cleanser with a minor exfoliant is not paused for repeating a class', () => {
  const cosrx = a(make(1, 'cleanser', COSRX, 14));
  const bhaLiquid = a(make(2, 'treatment', 'Water, Salicylic Acid', 2));
  // BHA as a main ingredient (first 5) → it is a "BHA cleanser".
  const bhaWash = a(make(3, 'cleanser', 'Water, Salicylic Acid, Glycerin', 7));

  it('minor = exfoliant after the first 5 and not declared', () => {
    expect(isMinorRinseOffExfoliant(cosrx)).toBe(true);
    expect(isMinorRinseOffExfoliant(bhaWash)).toBe(false);
    expect(isMinorRinseOffExfoliant(a(make(4, 'toner', COSRX, 7)))).toBe(false);
    const declared = a({ ...make(5, 'cleanser', '', 7), declaredActives: ['bha'] } as Product);
    expect(isMinorRinseOffExfoliant(declared)).toBe(false);
  });

  it('the BHA treatment is kept, the cleanser stays, the BHA wash is paused', () => {
    const r = proposeReset([cosrx, bhaLiquid, bhaWash]);
    expect(r.keep).toEqual(expect.arrayContaining([1, 2]));
    expect(r.pause).toContainEqual({ id: 3, reason: 'exfoliation' });
  });

  it('a minor cleanser does not make other BHA products "not reintroduced"', () => {
    // A BHA treatment paused for comedones (C1 in a leave-on) must still come back in D4.
    const c1Bha = a(make(6, 'treatment', 'Isopropyl Myristate, Water, Salicylic Acid', 2));
    const r = proposeReset([cosrx, c1Bha]);
    expect(r.pause).toContainEqual({ id: 6, reason: 'comedones' });
    expect(r.keep).toContain(1);
    expect(r.notReintroduced).not.toContain(6);
    expect(r.reintro.map((x) => x.id)).toContain(6);
  });

  it('when the total load is too high, the cleanser is trimmed last', () => {
    const toner = a(make(7, 'toner', 'Water, Glycolic Acid', 7));
    const r = proposeReset([cosrx, bhaLiquid, toner]);
    expect(r.keep).toContain(1);
    expect(r.pause).toContainEqual({ id: 7, reason: 'exfoliation' });
  });
});
