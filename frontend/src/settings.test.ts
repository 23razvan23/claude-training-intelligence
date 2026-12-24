import { describe, expect, it } from 'vitest';
import type { SettingEntry } from './api/types';
import { defaultDrafts, fromInput, pendingChanges, toInput } from './settings';

const share: SettingEntry = { path: 'a', value: 0.25, defaultValue: 0.25, rationale: '', group: 'recovery', kind: 'DECIMAL', unit: 'share', min: 0.1, max: 0.5 };
const days: SettingEntry = { path: 'b', value: 7, defaultValue: 7, rationale: '', group: 'review', kind: 'INTEGER', unit: 'days' };

describe('settings helpers', () => {
  it('shows shares as percentages and reads them back without rounding noise', () => {
    expect(toInput(share, 0.1)).toBe('10');
    expect(toInput(share, 0.07)).toBe('7');
    expect(fromInput(share, '30')).toBe(0.3);
    expect(fromInput(share, '7,5')).toBe(0.075);
    expect(fromInput(days, ' 9 ')).toBe(9);
    expect(fromInput(days, '')).toBeNull();
    expect(fromInput(days, 'ten')).toBeNull();
  });

  it('counts only values that differ, and keeps unreadable text apart', () => {
    expect(pendingChanges([share, days], { a: '25', b: '7' })).toEqual({ changes: {}, unreadable: [] });
    expect(pendingChanges([share, days], { a: '30', b: 'x' })).toEqual({ changes: { a: 0.3 }, unreadable: ['b'] });
    expect(defaultDrafts([share, days])).toEqual({ a: '25', b: '7' });
  });
});
