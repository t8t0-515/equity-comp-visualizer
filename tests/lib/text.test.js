import { describe, expect, it } from 'vitest';
import { fill, forView, hasKey, lookup, t, tf, tfUsing } from '../../src/lib/text.js';

describe('t', () => {
  it('looks up a plain string', () => {
    expect(t('app.title')).toBe('Equity Comp Visualizer');
  });

  it('picks the voice from the view', () => {
    expect(t('lenses.tax.band', {}, 'participant')).toBe('Your taxes');
    expect(t('lenses.tax.band', {}, 'admin')).toBe('Company duties');
  });

  it('picks the plural form from {count}', () => {
    expect(t('lensBar.conflictCount', { count: '1' })).toBe('1 conflict');
    expect(t('lensBar.conflictCount', { count: '2' })).toBe('2 conflicts');
    expect(t('lensBar.conflictCount', { count: '1,000' })).toBe('1,000 conflicts');
  });

  it('picks the voice and then the plural', () => {
    const values = { exerciseDate: 'Mar 2, 2028', windowClose: 'Dec 30, 2027', count: '1' };
    expect(t('banner.messages.exerciseAfterWindow.participant.text', values)).toMatch(/the 1 vested option is cancelled/);
    expect(t('banner.messages.exerciseAfterWindow.participant.text', { ...values, count: '1,666' })).toMatch(/1,666 vested options are cancelled/);
  });

  it('fills placeholders with formatted values', () => {
    expect(t('grantStrip.grant', { options: '4,000', strike: '$10.00' })).toBe('4,000 NSOs at $10.00');
  });

  it('throws in development when a placeholder or key is missing', () => {
    expect(() => t('grantStrip.grant', { options: '4,000' })).toThrow(/needs \{strike\}/);
    expect(() => t('no.such.key')).toThrow(/Unknown content key/);
    expect(() => t('lensBar.conflictCount', {})).toThrow(/needs \{count\}/);
    expect(() => t('app.vehicles')).toThrow(/isn't a string/);
  });
});

describe('tf', () => {
  it('formats raw values by their placeholder names first', () => {
    expect(tf('grantStrip.grant', { options: 4000, strike: 10 })).toBe('4,000 NSOs at $10.00');
    expect(tf('grantStrip.granted', { grantDate: '2026-01-15' })).toBe('Granted Jan 15, 2026');
  });

  it('binds to a view', () => {
    const admin = forView('admin');
    expect(admin.t('sections.summary')).toBe('Tasks');
    expect(forView('participant').t('sections.summary')).toBe('Summary');
  });
});

describe('helpers', () => {
  it('reports whether a key exists', () => {
    expect(hasKey('app.title')).toBe(true);
    expect(hasKey('app.nope')).toBe(false);
    expect(lookup('app.views.admin')).toBe('Administrator');
  });

  it('tfUsing passes count to a plural whose words don\'t show it', () => {
    const key = 'wiki.articles.Section 16.scenario.companyFiles';
    expect(tfUsing(key, { count: 1, lastDay: '2027-10-01' }, 'admin')).toBe('The company prepares and files it for the insider.');
    expect(tfUsing(key, { count: 3 }, 'admin')).toBe('The company prepares and files them for the insider.');
  });

  it('fills any template', () => {
    expect(fill('{a} and {b}', { a: '1', b: '2' })).toBe('1 and 2');
  });
});
