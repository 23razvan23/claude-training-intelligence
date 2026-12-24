import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useApplySettings, useFixedSettings, useSaveSettings, useSettings, useSettingsVersions } from '../api/hooks';
import { ApiError } from '../api/client';
import type { SettingEntry, SettingsProblem, SettingsSaveResult, SettingsVersion, SettingValue } from '../api/types';
import { useAthleteSelection } from '../athleteContext';
import { defaultDrafts, fromInput, GROUPS, pendingChanges, toInput } from '../settings';

// Every [configurable] value of the adaptive engine, editable by the coach (stage 2-5, ADR 0024). The server checks
// every value again; a save adds a new version and recalculates. Frozen and file-based values are shown only.

const VERSIONS_SHOWN = 5;

export function SettingsPage() {
  const { t } = useTranslation();
  const { athleteId } = useAthleteSelection();
  const { data, error, isLoading } = useSettings();
  const save = useSaveSettings();
  const apply = useApplySettings();
  // Text typed per setting, and the version the coach was looking at when the first edit was made.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [base, setBase] = useState<number | null>(null);
  const [note, setNote] = useState('');
  // Which groups are open: kept here so that correcting a marked value doesn't fold its group away.
  const [opened, setOpened] = useState<Record<string, boolean>>({});

  if (isLoading) return <p className="muted">{t('common.loading')}</p>;
  if (error || !data) return <p className="warn">{t('common.error', { message: error?.message ?? '' })}</p>;

  const { changes, unreadable } = pendingChanges(data.values, drafts);
  const count = Object.keys(changes).length;
  const problems = problemsOf(save.error);
  const outdated = save.error instanceof ApiError && save.error.code === 'SETTINGS_OUTDATED';

  const edit = (next: (d: Record<string, string>) => Record<string, string>) => {
    if (Object.keys(drafts).length === 0) setBase(data.version);
    setDrafts(next);
    save.reset();
    apply.reset();
  };
  const clear = () => {
    setDrafts({});
    setBase(null);
    setNote('');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (count === 0 || unreadable.length > 0) return;
    apply.reset();
    save.mutate({ baseVersion: base ?? data.version, changes, note: note.trim() || undefined }, { onSuccess: clear });
  };
  const result = apply.data ?? save.data;

  return (
    <section className="stack settings" data-testid="settings-page">
      <h1>{t('settings.title')}</h1>
      <div className="card stack">
        <p className="small">{t('settings.intro')}</p>
        <p className="small">{t('settings.effect')}</p>
        <p className="muted small">{t('settings.heuristic')}</p>
        <div className="row wrap">
          <span className="badge">{t('settings.version', { n: data.version })}</span>
          <span className="spacer" />
          <button type="button" className="ghost" disabled={apply.isPending || save.isPending} onClick={() => { save.reset(); apply.mutate(); }}>
            {apply.isPending ? t('settings.recalculating') : t('settings.recalculate')}
          </button>
        </div>
      </div>

      <form className="stack" onSubmit={submit} noValidate>
        {GROUPS.map((group) => {
          const items = data.values.filter((v) => v.group === group);
          if (items.length === 0) return null;
          const off = items.filter((v) => v.value !== v.defaultValue).length;
          const bad = items.some((v) => unreadable.includes(v.path) || problems.some((p) => p.path === v.path));
          return (
            <details
              className="card"
              key={group}
              data-testid={`group-${group}`}
              open={opened[group] || bad}
              onToggle={(e) => {
                const open = e.currentTarget.open;
                setOpened((o) => (o[group] === open ? o : { ...o, [group]: open }));
              }}
            >
              <summary>
                <strong>{t(`settings.group.${group}`)}</strong>{' '}
                <span className="muted small">
                  {t('settings.groupCount', { n: items.length })}
                  {off > 0 && ` · ${t('settings.groupChanged', { n: off })}`}
                </span>
              </summary>
              <ul className="list settings-list">
                {items.map((entry) => (
                  <SettingRow
                    key={entry.path}
                    entry={entry}
                    draft={drafts[entry.path]}
                    dirty={entry.path in changes || unreadable.includes(entry.path)}
                    unreadable={unreadable.includes(entry.path)}
                    problem={problems.find((p) => p.path === entry.path)}
                    onChange={(text) => edit((d) => ({ ...d, [entry.path]: text }))}
                  />
                ))}
              </ul>
            </details>
          );
        })}

        <div className="card stack save-bar">
          <label>
            {t('settings.note')}
            <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className="row wrap">
            <button type="submit" disabled={count === 0 || unreadable.length > 0 || save.isPending}>
              {save.isPending ? t('settings.saving') : count === 0 ? t('settings.saveNone') : t('settings.save', { count })}
            </button>
            <button type="button" className="ghost" disabled={Object.keys(drafts).length === 0} onClick={() => { clear(); save.reset(); }}>
              {t('settings.discard')}
            </button>
            <button type="button" className="ghost" onClick={() => edit(() => defaultDrafts(data.values))}>
              {t('settings.resetAll')}
            </button>
          </div>
          <p className="muted small">{t('settings.resetAllHint')}</p>
          {outdated && (
            <div className="banner" role="alert">
              <span>{t('settings.outdated')}</span>
              <button type="button" onClick={() => { setBase(data.version); save.reset(); }}>
                {t('settings.reload')}
              </button>
            </div>
          )}
          {problems.length > 0 && <p className="error" role="alert">{t('settings.invalid')}</p>}
          {save.error && !outdated && problems.length === 0 && (
            <p className="error" role="alert">
              {t('common.error', { message: save.error.message })} {t('settings.uncertain')}
            </p>
          )}
          {apply.error && <p className="error" role="alert">{t('common.error', { message: apply.error.message })}</p>}
          {result && <Outcome result={result} recalculated={result === apply.data} retrying={apply.isPending} onRetry={() => { save.reset(); apply.mutate(); }} />}
        </div>
      </form>

      <History labels={data.values} />
      <Fixed athleteId={athleteId ?? undefined} />
    </section>
  );
}

function problemsOf(error: unknown): SettingsProblem[] {
  if (!(error instanceof ApiError) || error.code !== 'SETTINGS_INVALID') return [];
  return (error.body as { problems?: SettingsProblem[] } | undefined)?.problems ?? [];
}

function useShow() {
  const { t } = useTranslation();
  /** A stored value as the coach reads it, with its unit. */
  return (entry: SettingEntry, v: SettingValue) => {
    if (entry.kind === 'BOOLEAN') return t(v ? 'settings.choice.on' : 'settings.choice.off');
    if (entry.kind === 'CHOICE') return t(entry.group === 'demand' ? `plan.demand.${v}` : `settings.choice.${v}`);
    const unit = t(`settings.unit.${entry.unit}`);
    return entry.unit === 'share' ? `${toInput(entry, v)}%` : entry.unit === 'ratio' ? String(v) : `${v} ${unit}`;
  };
}

function SettingRow({
  entry,
  draft,
  dirty,
  unreadable,
  problem,
  onChange,
}: {
  entry: SettingEntry;
  draft?: string;
  dirty: boolean;
  unreadable: boolean;
  problem?: SettingsProblem;
  onChange: (text: string) => void;
}) {
  const { t } = useTranslation();
  const show = useShow();
  const text = draft ?? toInput(entry, entry.value);
  const id = `setting-${entry.path}`;
  const label = t(`settings.items.${entry.path}.label`);
  const atDefault = fromInput(entry, text) === entry.defaultValue;
  const unit = entry.unit === 'none' || entry.unit === 'ratio' ? '' : t(`settings.unit.${entry.unit}`);

  return (
    <li className={dirty ? 'setting dirty' : 'setting'} data-testid={id}>
      <label htmlFor={id} className="setting-label">{label}</label>
      <div className="row wrap">
        {entry.kind === 'BOOLEAN' || entry.kind === 'CHOICE' ? (
          <select id={id} value={text} onChange={(e) => onChange(e.target.value)}>
            {(entry.kind === 'BOOLEAN' ? ['true', 'false'] : (entry.choices ?? [])).map((c) => (
              <option key={c} value={c}>{show(entry, entry.kind === 'BOOLEAN' ? c === 'true' : c)}</option>
            ))}
          </select>
        ) : (
          <>
            <input id={id} className="setting-number" inputMode="decimal" value={text} aria-invalid={unreadable || !!problem} onChange={(e) => onChange(e.target.value)} />
            {unit && <span className="muted small">{unit}</span>}
          </>
        )}
        <span className="spacer" />
        {!atDefault && (
          <button type="button" className="ghost" aria-label={`${t('settings.reset')}: ${label}`} onClick={() => onChange(toInput(entry, entry.defaultValue))}>
            {t('settings.reset')}
          </button>
        )}
      </div>
      <p className="muted small">
        {t('settings.default', { v: show(entry, entry.defaultValue) })}
        {entry.min != null && entry.max != null && ` · ${t('settings.range', { min: toInput(entry, entry.min), max: show(entry, entry.max) })}`}
      </p>
      <p className="muted small">{t(`settings.items.${entry.path}.why`)}</p>
      {unreadable && <p className="error small">{t('settings.problem.NUMBER')}</p>}
      {problem && <p className="error small" role="alert">{t(`settings.problem.${problem.code}`, problemParams(t, entry, problem))}</p>}
    </li>
  );
}

function problemParams(t: (key: string) => string, entry: SettingEntry, p: SettingsProblem) {
  const params: Record<string, string | number> = { ...p.params };
  if (p.code === 'RANGE') {
    params.min = toInput(entry, Number(p.params.min));
    params.max = toInput(entry, Number(p.params.max));
  }
  if (p.params.smaller) params.smaller = t(`settings.items.${p.params.smaller}.label`);
  if (p.params.larger) params.larger = t(`settings.items.${p.params.larger}.label`);
  return params;
}

function Outcome({ result, recalculated, retrying, onRetry }: { result: SettingsSaveResult; recalculated: boolean; retrying: boolean; onRetry: () => void }) {
  const { t } = useTranslation();
  const failed = result.athletes.some((a) => a.failedStep);
  return (
    <div className="stack" role="status" data-testid="save-outcome">
      <p className={result.saved || recalculated ? 'ok' : 'muted'}>
        {result.saved
          ? t('settings.saved', { n: result.version })
          : recalculated
            ? t('settings.applied', { n: result.version })
            : t('settings.nothingSaved')}
      </p>
      <ul className="list small">
        {result.athletes.map((a) => (
          <li key={a.athleteId} className={a.failedStep ? 'error' : ''}>
            {a.failedStep
              ? t(`settings.athleteFailed.${a.failedStep}`, { name: a.name })
              : t('settings.athleteOk', { name: a.name, pending: a.pending })}
          </li>
        ))}
      </ul>
      {failed && (
        <button type="button" disabled={retrying} onClick={onRetry}>
          {t('settings.tryAgain')}
        </button>
      )}
    </div>
  );
}

function History({ labels }: { labels: SettingEntry[] }) {
  const { t } = useTranslation();
  const show = useShow();
  const { data } = useSettingsVersions();
  const [all, setAll] = useState(false);
  if (!data) return null;
  const byPath = new Map(labels.map((e) => [e.path, e]));
  const line = (c: SettingsVersion['changes'][number]) => {
    const e = byPath.get(c.path);
    const value = (v: SettingValue | null | undefined) => (v == null ? t('common.none') : e ? show(e, v) : String(v));
    return t('settings.change', { label: e ? t(`settings.items.${c.path}.label`) : c.path, from: value(c.from), to: value(c.to) });
  };
  return (
    <div className="card stack" data-testid="settings-history">
      <h2>{t('settings.history')}</h2>
      <ul className="list small">
        {data.slice(0, all ? data.length : VERSIONS_SHOWN).map((v) => (
          <li key={v.version}>
            <strong>{t('settings.historyEntry', { n: v.version, date: v.createdAt.slice(0, 10), who: v.createdBy ?? t('settings.byApp') })}</strong>
            {v.note && <div className="pre">{v.note}</div>}
            {v.changes.map((c) => (
              <div key={c.path} className="muted">{line(c)}</div>
            ))}
          </li>
        ))}
      </ul>
      {!all && data.length > VERSIONS_SHOWN && (
        <button type="button" className="ghost" onClick={() => setAll(true)}>
          {t('settings.more', { n: data.length })}
        </button>
      )}
    </div>
  );
}

function Fixed({ athleteId }: { athleteId?: number }) {
  const { t, i18n } = useTranslation();
  const { data } = useFixedSettings(athleteId);
  if (!data) return null;
  // Pass marks come from the model's stored targets; their names are shown as stored when there is no translation.
  const label = (key: string) => (i18n.exists(`settings.fixed.item.${key}`) ? t(`settings.fixed.item.${key}`) : key.replace(/^mark\./, '').replace(/_/g, ' '));
  return (
    <div className="card stack" data-testid="settings-fixed">
      <h2>{t('settings.fixed.title')}</h2>
      {data.map((g) => (
        <details key={g.group} data-testid={`fixed-${g.group}`}>
          <summary><strong>{t(`settings.fixed.group.${g.group}`)}</strong></summary>
          <p className="muted small">{t(`settings.fixed.why.${g.group}`)}</p>
          <dl className="fixed-list small">
            {g.items.map((i) => (
              <div key={i.key}>
                <dt className="muted">{label(i.key)}</dt>
                <dd>{i.value}</dd>
              </div>
            ))}
          </dl>
        </details>
      ))}
    </div>
  );
}
