import { describe, expect, it } from 'vitest';
import us2026 from '../../src/rules/years/us-2026.js';

describe('rules/years/us-2026.js', () => {
  it('gives every value a source', () => {
    for (const [key, entry] of Object.entries(us2026)) {
      if (key === 'year') continue;
      expect(entry, key).toHaveProperty('value');
      expect(entry.source, key).toMatch(/\S/);
    }
  });

  it('holds the rates the example uses (CLAUDE.md 7.4.2, section 8)', () => {
    expect(us2026.supplementalFlatRate.value).toBe(0.22);
    expect(us2026.socialSecurityRate.value).toBe(0.062);
    expect(us2026.medicareRate.value).toBe(0.0145);
    expect(us2026.form4BusinessDays.value).toBe(2);
    expect(us2026.form144.value).toEqual({ shares: 5000, dollars: 50000, months: 3 });
  });

  it('lists the rates the bracket and long-term settings offer (How It Works sheet 5)', () => {
    expect(us2026.incomeTaxRates.value).toEqual([0.1, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37]);
    expect(us2026.longTermGainRates.value).toEqual([0, 0.15, 0.2]);
  });
});
