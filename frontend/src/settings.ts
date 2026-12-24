// Settings screen helpers (stage 2-5, ADR 0024). Pure. Shares are stored as 0.25 and shown as 25 %.
import type { SettingEntry, SettingValue } from './api/types';

const round = (v: number) => Math.round(v * 1e6) / 1e6;

/** A stored value as the text of its input. */
export function toInput(e: Pick<SettingEntry, 'unit'>, v: SettingValue): string {
  return typeof v === 'number' ? String(e.unit === 'share' ? round(v * 100) : v) : String(v);
}

/** The stored value an input's text stands for; null when a number can't be read. A comma works as a decimal point. */
export function fromInput(e: Pick<SettingEntry, 'kind' | 'unit'>, text: string): SettingValue | null {
  if (e.kind === 'BOOLEAN') return text === 'true';
  if (e.kind === 'CHOICE') return text;
  const n = Number(text.trim().replace(',', '.'));
  if (text.trim() === '' || !Number.isFinite(n)) return null;
  return e.unit === 'share' ? round(n / 100) : n;
}

/** The edits that really differ from the current values, and those that can't be read. */
export function pendingChanges(values: SettingEntry[], drafts: Record<string, string>) {
  const changes: Record<string, SettingValue> = {};
  const unreadable: string[] = [];
  for (const e of values) {
    const text = drafts[e.path];
    if (text === undefined) continue;
    const v = fromInput(e, text);
    if (v === null) unreadable.push(e.path);
    else if (v !== e.value) changes[e.path] = v;
  }
  return { changes, unreadable };
}

/** Drafts that put every value at its default (nothing is saved until the coach saves). */
export function defaultDrafts(values: SettingEntry[]): Record<string, string> {
  return Object.fromEntries(values.map((e) => [e.path, toInput(e, e.defaultValue)]));
}

export const GROUPS = ['load', 'readiness', 'tolerance', 'review', 'recovery', 'volume', 'other', 'demand'] as const;
