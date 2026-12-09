import { describe, expect, it } from 'vitest';
import { controls } from '../../src/fields/controls.js';

describe('typed controls', () => {
  it('show state values formatted, and a typed bad value as typed', () => {
    expect(controls.number.display(4000)).toBe('4,000');
    expect(controls.money.display(10)).toBe('$10.00');
    expect(controls.percent.display(0.25)).toBe('25%');
    expect(controls.date.display('2028-03-02')).toBe('Mar 2, 2028');
    expect(controls.number.display('3,0x0')).toBe('3,0x0');
    expect(controls.date.display('Mar 2')).toBe('Mar 2');
    expect(controls.money.display(null)).toBe('');
  });

  it('read numbers with or without grouping, dollar signs and percent signs', () => {
    expect(controls.number.parse('4,000')).toEqual({ ok: true, value: 4000 });
    expect(controls.number.parse(' 2083 ')).toEqual({ ok: true, value: 2083 });
    expect(controls.money.parse('$25.50')).toEqual({ ok: true, value: 25.5 });
    expect(controls.money.parse('25.')).toEqual({ ok: true, value: 25 });
    expect(controls.percent.parse('30%')).toEqual({ ok: true, value: 0.3 });
    expect(controls.percent.parse('6.2')).toEqual({ ok: true, value: 0.062 });
  });

  it('keep what can\'t be read, for stage 2 to report, and empty as null', () => {
    expect(controls.number.parse('abc')).toEqual({ ok: false, raw: 'abc' });
    expect(controls.money.parse('$')).toEqual({ ok: false, raw: '$' });
    expect(controls.number.parse('   ')).toEqual({ ok: false, raw: null });
  });

  it('read dates in the formats the screen shows and common typed ones', () => {
    for (const text of ['Mar 2, 2028', 'March 2, 2028', 'Mar 2 2028', '3/2/2028', '2028-03-02']) {
      expect(controls.date.parse(text), text).toEqual({ ok: true, value: '2028-03-02' });
    }
  });

  it('wait for a full date, and refuse a day that doesn\'t exist', () => {
    expect(controls.date.parse('Mar 2, 20')).toEqual({ ok: false, raw: 'Mar 2, 20' });
    expect(controls.date.parse('Feb 30, 2028')).toEqual({ ok: false, raw: 'Feb 30, 2028' });
    expect(controls.date.parse('Feb 29, 2028')).toEqual({ ok: true, value: '2028-02-29' });
  });
});
