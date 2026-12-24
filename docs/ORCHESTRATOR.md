# Orchestrator handover

How this project is run with Claude Code: one **orchestrator** session plans the work and opens
one **child** session per item; the children write the code. This file holds the orchestrator's
working rules, so a new orchestrator (on any Claude account) can start from the repository alone.

- Project status, results and next steps: [`docs/PLAN.md`](PLAN.md) (always read it first).
- The prompt for each remaining stage, and the shared preamble every child needs: [`docs/PROMPTS.md`](PROMPTS.md).
- Decisions: [`docs/adr/`](adr/). Independent review and its items R-01…R-15 (all done): [`docs/REVIEW.md`](REVIEW.md).

Keep this file short and current. Update the "Open items" section whenever a session ends with something left waiting on the coach.

---

## 1. Starting a new orchestrator

Start a cloud session (claude.ai/code or the Claude mobile app; Claude Code desktop is not needed)
with the repository `23razvan23/claude-training-intelligence` selected, the default cloud
environment (only package registries are needed; Garmin traffic runs from the coach's Mac), and
this message:

```text
You are the orchestrator for this project. Read docs/ORCHESTRATOR.md and follow it, then
docs/PLAN.md, docs/PROMPTS.md, and skim the newest ADRs. Check main's CI and any open PRs, give me
a short status, propose the next item(s) with a recommendation, and ask which to start. Do not
open a child session until I confirm.
```

The orchestrator needs the session tools that create and read other sessions (`create_session`,
`list_sessions`, `get_session`, `list_events`, `send_message`). GitHub access goes through the
coach's connected GitHub account (https://claude.ai/connect-github) and the Claude GitHub App on
this repository.

## 2. How the coach wants to work

- **One focused item per child session.** Open a child only after the coach confirms (they usually
  say "start the next one(s)", "go", or pick an offered option). Parallel children are fine when
  the coach agrees and the items touch different code.
- **Model per child:** Opus for design-heavy or risky work (scoring, data pipeline, schema, rules
  engine, plan generator); Sonnet for focused, well-specified work (tests, CI, docs, small UI,
  small fixes). Title ends in "(Opus)" or "(Sonnet)"; tags `["cti-orchestrator", "<item-id>"]`.
- **The orchestrator does not write product code.** It plans, opens children, reviews merged work
  and proposes the next step.
- **Never approve a child's plan on the coach's behalf.** Plans are approved by the coach in the
  child session.
- **Heavy sessions:** when a child grows to hundreds of thousands of tokens, move the remaining work
  to a fresh session with a self-contained prompt, and tell the old one (`send_message`) to stand
  down. Do the same for the orchestrator itself: write a handover, update this file.
- **Plain language.** The coach is a running coach, not a developer.

## 3. After a child finishes (the review loop)

When the coach says a child is done:
1. `git fetch --depth=400 origin main`; read what merged (`git log --merges`, the key diffs, new or
   changed ADRs).
2. Check CI on main and on the PR (`gh api repos/23razvan23/claude-training-intelligence/commits/<sha>/check-runs`;
   job logs for failures). CI is the source of truth: cloud sessions often cannot run Gradle.
3. For UI work, look at the committed screenshots (390 px, light and dark).
4. Report in plain words: what was done, anything wrong or risky (with file and reason), and what
   the coach must run on their Mac.
5. Propose the next item(s) in a short table (item, why now, model) with one recommendation, and ask.

## 4. Writing a child prompt

Every child prompt starts with the **shared preamble** in `docs/PROMPTS.md` (it already holds the
standing rules: restate the plan and wait for a go; [configurable] numbers; data stays on the Mac;
never edit a merged migration and check main for the newest V-number; CI green before asking to
merge; no other sessions; Phase 2 inputs never go into `day_features`; the golden check). Then add:

- the current state in two or three lines (active model, what just merged);
- the stage prompt from `docs/PROMPTS.md`, adjusted to what has changed since it was written;
- which other children are running in parallel and which files they touch ("on conflicts in
  docs/PLAN.md, merge origin/main and keep both sides");
- for a big stage: "propose 2–3 small PRs; open them one at a time and stop after each until the
  coach merges it";
- for a tiny fix: "no need to wait for a go".

Lessons that produced these rules: a PR was once merged with a failing backend test because the
child could not run Gradle (hence "CI green"); an early child started further sessions on its own
(hence "no other sessions"); parallel children collided on migration numbers (hence "check main").

## 5. Standing constraints (from the ADRs)

- **Live holdout until 2027-02-19** (ADR 0009/0013): do not change `day_features` columns,
  `FEATURE_VERSION` or how scores are computed (ADR 0008 is frozen). The coach's golden check
  (ADR 0017) must keep saying `0 differences` after updates touching `metrics/` or `ingestion/`.
- **Garmin credentials** (ADR 0011): tokens only, never the password; never ask for passwords,
  tokens, MFA codes or `.env` values in chat.
- **Settings** are coach-wide (ADR 0018 D2 assumption); ask the coach if per-athlete thresholds are
  ever wanted.

## 6. The coach's routine on the Mac

- Update: `git checkout main && git pull && docker compose up --build -d`.
- After updates touching `metrics/` or `ingestion/`: `docker compose run --rm app golden check --athlete 1` → `0 differences`.
- Every week or two until 2027-02-19: import a Whoop export **and** a Garmin export, then Recompute features (live holdout).
- Backups are written and verified nightly; copy `backups/` to another disk now and then, and keep `.env` elsewhere.

## 7. Open items (as of 2026-12-24)

Phase 0, Phase 1 and review items R-01…R-15 are done. Phase 2 (`docs/PLAN.md` §5):

| Item | State | What the coach owes |
|---|---|---|
| 2-0 … 2-3 | Done in code (#42, #45–#55) | Use the Today/Plan suggestion cards; report anything odd. |
| 2-4 Backtest PR 1 (replay) | Merged (#56, ADR 0023) | Run `docker compose run --rm app backtest --athlete 1 --races … --hard-weeks …` on the Mac (ADR 0023) and paste the summary. |
| 2-4 Backtest PR 2 (report + marking screen) | Not started | The backtest summary, race dates and the hard weeks remembered. |
| 2-5 Settings screen | Done in code (ADR 0024) | Merge, update, golden check, then change a rule threshold, see it in the suggestions, and reset it (steps in the PR). |

Then Phase 2 closes (every rule has a scenario test, the backtest is reviewed), followed by
Phase 3 (plan builder, 3-1…3-3) and Phase 4 (extensions). Prompts: `docs/PROMPTS.md`.
