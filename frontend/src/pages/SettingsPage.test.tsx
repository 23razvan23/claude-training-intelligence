import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '../i18n';
import en from '../i18n/en.json';
import type { SettingEntry, SettingsCurrent } from '../api/types';
import { AthleteProvider } from '../athleteContext';
import { SettingsPage } from './SettingsPage';

// The Settings screen on synthetic data: edit, reset, save, refusals and a failed recalculation.

const entry = (path: string, over: Partial<SettingEntry>): SettingEntry => ({
  path, value: 0, defaultValue: 0, rationale: '', group: 'volume', kind: 'DECIMAL', unit: 'share', min: 0, max: 0.5, ...over,
});

const current = (version: number, margin = 0.1): SettingsCurrent => ({
  version,
  createdAt: '2026-11-18T10:00:00Z',
  values: [
    entry('engine.volume.toleranceMargin', { value: margin, defaultValue: 0.1, max: 0.3 }),
    entry('engine.volume.acwrThreshold', { value: 1.3, defaultValue: 1.3, unit: 'ratio', min: 0.5, max: 2.5 }),
    entry('planning.defaultDemand.hills', { value: 'KEY', defaultValue: 'SUPPORTING', group: 'demand', kind: 'CHOICE', unit: 'none', min: null, max: null, choices: ['KEY', 'SUPPORTING', 'EASY'] }),
  ],
});

type Answer = { status: number; body: unknown };

function renderPage(onSave: (body: unknown) => Answer, onApply?: () => Answer) {
  const posts: { url: string; body: unknown }[] = [];
  let now = current(3);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } });
      if (url === '/api/auth/csrf') return json({ token: 't' });
      if (init?.method === 'POST') {
        const body = init.body ? JSON.parse(String(init.body)) : null;
        posts.push({ url, body });
        const answer = url === '/api/settings/apply' ? onApply!() : onSave(body);
        if (answer.status === 409) now = current(4, 0.2);
        return json(answer.body, answer.status);
      }
      if (url === '/api/settings') return json(now);
      if (url === '/api/settings/versions')
        return json([
          { version: 3, createdAt: '2026-11-18T10:00:00Z', createdBy: 'coach', note: 'gentler', changes: [{ path: 'engine.volume.toleranceMargin', from: 0.15, to: 0.1 }] },
          { version: 1, createdAt: '2026-11-01T10:00:00Z', note: 'Defaults (stage 2-2)', changes: [] },
        ]);
      if (url.startsWith('/api/settings/fixed')) return json([{ group: 'module1', items: [{ key: 'baselineMinDays', value: '14' }] }]);
      if (url === '/api/athletes') return json([{ id: 1, name: 'Ana' }]);
      return json({ username: 'coach', role: 'COACH' });
    }),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <AthleteProvider>
        <SettingsPage />
      </AthleteProvider>
    </QueryClientProvider>,
  );
  return posts;
}

const input = () => screen.findByLabelText('Allowed above tolerance');
const saved = (version: number, athletes: unknown[] = [{ athleteId: 1, name: 'Ana', pending: 2 }]) => ({ status: 200, body: { saved: true, version, athletes } });

describe('Settings', () => {
  it('shows value, unit, default, range and history, and the frozen values without inputs', async () => {
    renderPage(() => saved(4));
    expect(await input()).toHaveValue('10');
    expect(screen.getByText('Default: 10% · Allowed: 0 to 30%')).toBeInTheDocument();
    expect(await screen.findByText('Version 3 · 2026-11-18 · coach')).toBeInTheDocument();
    expect(screen.getByText('Allowed above tolerance: 15% → 10%')).toBeInTheDocument();
    const fixed = await screen.findByTestId('settings-fixed');
    expect(within(fixed).getByText('Days needed for a baseline')).toBeInTheDocument();
    expect(fixed.querySelectorAll('input, select')).toHaveLength(0);
  });

  it('sends only what differs, with the version that was looked at, and reports the athletes', async () => {
    const posts = renderPage(() => saved(4));
    expect(screen.queryByRole('button', { name: /^Save \d/ })).not.toBeInTheDocument();
    fireEvent.change(await input(), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reset: Hills', hidden: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Save 2 changes' }));
    await screen.findByText('Saved as version 4.');
    expect(screen.getByText('Ana: up to date, 2 pending suggestion(s).')).toBeInTheDocument();
    expect(posts).toEqual([
      { url: '/api/settings', body: { baseVersion: 3, changes: { 'engine.volume.toleranceMargin': 0.2, 'planning.defaultDemand.hills': 'SUPPORTING' } } },
    ]);
  });

  it('reset all fills in the defaults and saves nothing until Save', async () => {
    const posts = renderPage(() => saved(4));
    await input();
    fireEvent.click(screen.getByRole('button', { name: 'Reset all to defaults' }));
    expect(screen.getByRole('button', { name: 'Save 1 change' })).toBeEnabled();
    expect(posts).toHaveLength(0);
  });

  it('marks a refused value', async () => {
    renderPage(() => ({
      status: 400,
      body: { detail: 'no', code: 'SETTINGS_INVALID', problems: [{ path: 'engine.volume.toleranceMargin', code: 'RANGE', params: { min: 0, max: 0.3 } }] },
    }));
    fireEvent.change(await input(), { target: { value: '90' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save 1 change' }));
    expect(await screen.findByText('Use a value from 0 to 30.')).toBeInTheDocument();
    expect(await input()).toHaveValue('90');
  });

  it('refuses text that is not a number without sending it', async () => {
    renderPage(() => saved(4));
    fireEvent.change(await input(), { target: { value: 'abc' } });
    expect(screen.getByText('Enter a number.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'No changes to save' })).toBeDisabled();
  });

  it('explains an outdated save, keeps the edit and uses the new version after reloading', async () => {
    let first = true;
    const posts = renderPage(() => {
      if (!first) return saved(5);
      first = false;
      return { status: 409, body: { detail: 'changed', code: 'SETTINGS_OUTDATED' } };
    });
    fireEvent.change(await input(), { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save 1 change' }));
    await screen.findByText(en.settings.outdated);
    await screen.findByText('Current version 4');
    fireEvent.click(screen.getByRole('button', { name: 'Reload current values' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save 1 change' }));
    await screen.findByText('Saved as version 5.');
    expect(posts.map((p) => (p.body as { baseVersion: number }).baseVersion)).toEqual([3, 4]);
  });

  it('says when the recalculation failed after saving, and can try again', async () => {
    const posts = renderPage(
      () => saved(4, [{ athleteId: 1, name: 'Ana', failedStep: 'SIGNALS', pending: 0 }]),
      () => ({ status: 200, body: { saved: false, version: 4, athletes: [{ athleteId: 1, name: 'Ana', pending: 1 }] } }),
    );
    fireEvent.change(await input(), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save 1 change' }));
    await screen.findByText(/signals could not be recalculated/);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('Recalculated with version 4.')).toBeInTheDocument());
    expect(posts.map((p) => p.url)).toEqual(['/api/settings', '/api/settings/apply']);
  });
});
