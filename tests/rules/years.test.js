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
});
