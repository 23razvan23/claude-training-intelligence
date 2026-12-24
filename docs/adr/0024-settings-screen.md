# ADR 0024: The Settings screen (stage 2-5)

- Status: accepted (2026-12-24; the coach took the recommendations on the plan's three questions)
- Related: ADR 0018 D2 and ADR 0021 D1-D3 (the settings store), ADR 0022 (rules), ADR 0023 (backtest), ADR 0008 and 0009 (frozen while the holdout runs).

## In plain words
The coach can now change every number the adaptive engine uses, on the Settings tab. Saving makes a new version and never edits an old one. The app then recalculates and checks the plans again, so the next suggestions follow the new numbers. Module 1's scoring and the pass marks of the Whoop comparison can only be looked at.

## Decisions
- **D1. What can be written.** `POST /api/settings` (coach) accepts dotted paths of `SettingsCatalog` and nothing else. Module 1 constants, the holdout marks and everything in `application.yml` are not in the catalog, so no request can change them. `GET /api/settings/fixed` shows them (coach), without secrets.
- **D2. Ranges and relations** (`SettingsRules`, checked on the server). Ranges are guard rails [configurable], heuristics, not sports science; each is shown next to its value. Relations: acute span < chronic span; short running window < long; short trend < long; swap window < days reviewed; Foster recorded days ≤ its window; sleep nights needed ≤ the debt window; days reviewed + race week ≤ 16, because the engine reads the plan 14 days ahead. `engine.restore.weeks` is at most 3, because it reads 28 days back. Relations are checked only when a change touches them.
- **D3. Versions.** The request names the version the coach looked at; if a newer one exists the save is refused (409), under the store's database lock. A save that changes nothing adds no version (numbers compare as numbers). One refused value saves nothing.
- **D4. After a save** (coach, question 3): for every athlete, signals are recomputed and then the rules run, in the same request. Signals are stored per settings version, so this is needed for any change, also one that only affects new sessions. Pending suggestions are expired and made again (their `dedup_key` holds the settings version); sessions decided on today are not proposed again. If an athlete's signals fail, their rules are **not** run (without signals the engine would expire everything), the version stays saved, the screen names the athlete, and `POST /api/settings/apply` repeats the step.
- **D5. Past records** keep their version: backtest runs and suggestions reference `settings_version` rows, which the database refuses to change. No migration.
- **D6. Screen texts.** Labels and explanations are i18n keys (`settings.items.<path>`); a backend test fails if a catalog value has none. The catalog's rationale stays the technical record. Shares are shown and typed as percentages. Texts that had a number written into them (next 7 days, 4-week window, −10%) now take it from the data or name no number.
- **D7. Editable review period and running windows** (coach, question 2), with D6's text corrections.
- **D8. Shown only** (coach, question 1): Today's strain target, Trends, check-in, activity matching and sync timing stay in `application.yml`.

## Known limits (not changed: scoring and rules logic were out of scope)
- The Trends chart draws its own 7- and 28-day lines (ADR 0016), whatever the engine's spans are.
- The volume rule's ACWR reason says "compared with the last 4 weeks" even if the chronic span is changed.
- The volume rule's rolling window is fixed at 7 days, and backtest classification values (ADR 0023) are command-line defaults; neither is on the screen.
