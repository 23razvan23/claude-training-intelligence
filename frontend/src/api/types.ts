export type Role = 'COACH' | 'ATHLETE';

export interface Me {
  id: number;
  username: string;
  role: Role;
  athleteId?: number;
}

export interface Zone {
  zone: number;
  min: number;
  max: number;
}

export interface Athlete {
  id: number;
  name: string;
  sex?: 'M' | 'F';
  birthYear?: number;
  hrMax?: number;
  restingHr?: number;
  lthr?: number;
  thresholdPaceSPerKm?: number;
  hrZones?: Zone[];
  paceZones?: unknown;
  timezone: string;
  injuryNotes?: string;
}

export type AthleteInput = Omit<Athlete, 'id'>;

export interface UserView {
  id: number;
  username: string;
  role: Role;
  athleteId?: number;
}

export type ImportKind = 'WHOOP_EXPORT' | 'GARMIN_EXPORT' | 'GARMIN_SYNC' | 'FIT_UPLOAD';
export type ImportStatus = 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';

export interface ImportBatch {
  id: number;
  athleteId: number;
  kind: ImportKind;
  filename?: string;
  status: ImportStatus;
  stats: Record<string, { inserted: number; duplicates: number; skipped: number }>;
  warnings: string[];
  error?: string;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  progress?: { phase: 'wellness' | 'activities' | 'fit' | 'whoop'; done: number; total?: number };
}

export interface CoverageDay {
  date: string;
  garminRestingHr: boolean;
  garminHrv: boolean;
  garminSleep: boolean;
  garminActivities: number;
  whoopRecovery: boolean;
  whoopStrain: boolean;
  whoopSleep: boolean;
  garminComplete: boolean;
  whoopComplete: boolean;
  paired: boolean;
}

export interface CoverageReport {
  from?: string;
  to?: string;
  totalDays: number;
  garminCompleteDays: number;
  whoopCompleteDays: number;
  pairedDays: number;
  fieldDays: Record<string, number>;
  pairedGaps: { from: string; to: string; days: number }[];
  days: CoverageDay[];
}

export interface FeatureSummary {
  featureVersion: string;
  days: number;
  withGarminCore: number;
  withWhoop: number;
  paired: number;
  from?: string;
  to?: string;
  pairedFrom?: string;
  pairedTo?: string;
  withoutBaseline: number;
  withoutLoad: number;
  activityLoadMethods: Record<string, number>;
}

export interface RecomputeResult {
  load: { computed: number; fromStream: number; fromAverage: number; withoutLoad: number; hrRest?: number; sexAssumed: boolean };
  features: { days: number; withGarminCore: number; withWhoop: number; paired: number; from?: string; to?: string };
  scores: ScoringOutcome;
}

/** What a daily-scoring run did (backend ScoringService.Outcome); `skipped` says why nothing was scored. */
export interface ScoringOutcome {
  modelVersion?: string;
  featureVersion?: string;
  days: number;
  withRecovery: number;
  withStrain: number;
  withSleepPerformance: number;
  lowerConfidence: number;
  withDrift: number;
  stale: number;
  profileChanged: boolean;
  from?: string;
  to?: string;
  lastDataDate?: string;
  skipped?: string;
}

interface ScoreMetrics {
  n: number;
  mae?: number;
  spearman?: number;
  bias?: number;
}

export interface ModelVersion {
  id: number;
  athleteId: number;
  version: string;
  status: 'CANDIDATE' | 'ACTIVE' | 'FROZEN' | 'RETIRED';
  featureVersion: string;
  trainFrom?: string;
  trainTo?: string;
  testFrom?: string;
  testTo?: string;
  passed: boolean;
  createdAt: string;
  /** Absent if never activated, or if it was already ACTIVE before activation times were recorded. */
  activatedAt?: string;
  retiredAt?: string;
  /** Why the daily scoring could not use this version; absent when it can. */
  contractIssue?: 'FEATURE_VERSION' | 'SCHEMA_VERSION';
  /** The ACTIVE version was created after this one, so this one can no longer be activated. */
  olderThanActive: boolean;
  metrics: {
    strain?: ScoreMetrics;
    recovery?: ScoreMetrics & { agreement?: number; green_red_rate?: number };
    targets?: { strain_mae_max: number; recovery_band_agreement_min: number; recovery_green_red_max: number };
    checks?: { strain_mae: boolean; strain_spearman?: boolean; recovery_band_agreement: boolean; recovery_green_red: boolean };
  };
}

// Live comparison with Whoop (stage 1b-3, ADR 0009 / ADR 0013). Rates are 0–1.
export interface Rate {
  k: number;
  n: number;
  value?: number;
  low?: number;
  high?: number;
}

export interface Stat {
  n: number;
  value?: number;
}

export interface RecoveryFigures {
  n: number;
  bandAgreement: Rate;
  greenRed: Rate;
  mae: Stat;
  spearman: Stat;
  lowerConfidence: number;
  confusion: Record<string, Record<string, number>>;
}

export interface StrainFigures {
  n: number;
  mae: Stat;
  spearman: Stat;
}

export type HoldoutScore = 'recovery' | 'strain' | 'sleepPerformance' | 'sleepNeed';

export interface HoldoutFigures {
  from: string;
  to: string;
  days: number;
  recovery: RecoveryFigures;
  strain: StrainFigures;
  strainLowCoverage: StrainFigures;
  sleepPerformanceMae: Stat;
  sleepNeedMae: Stat;
  groups: Record<HoldoutScore, Record<string, number>>;
}

export interface HoldoutSide {
  bandAgreement: Rate;
  greenRed: Rate;
  recoveryMae: Stat;
}

export interface HoldoutMark {
  key: string;
  comparison: '>=' | '<=';
  target: number;
  value?: number;
  n: number;
  rate?: Rate;
  met?: boolean;
}

export type HoldoutState = 'NOT_ENOUGH_DAYS_YET' | 'INTERIM' | 'FINAL' | 'NOT_ENOUGH_DAYS_BY_RULE';

export interface HoldoutDay {
  date: string;
  recoveryGroup: string;
  ourRecovery?: number;
  ourBand?: string;
  whoopRecovery?: number;
  whoopBand?: string;
  lowerConfidence: boolean;
  strainGroup: string;
  ourStrain?: number;
  whoopStrain?: number;
  lowCoverage: boolean;
  sleepGroup: string;
  ourSleepPerf?: number;
  whoopSleepPerf?: number;
  naiveRecovery?: number;
  naiveBand?: string;
}

export interface HoldoutReport {
  modelVersion: string;
  status: string;
  activatedAt?: string;
  retiredAt?: string;
  protocol: string;
  source: string;
  marks: Record<string, unknown>;
  windowFrom: string;
  windowTo?: string;
  whoopEnd: string;
  lastScoredDate?: string;
  phase: 'RUNNING' | 'ENDED' | 'RETIRED';
  verdict: { state: HoldoutState; overall?: 'PASS' | 'NOT_MET'; recoveryDays: number; minRecoveryDays: number; marks: HoldoutMark[] };
  cumulative: HoldoutFigures;
  rolling?: HoldoutFigures;
  weeks: HoldoutFigures[];
  naive: { n: number; skippedNoWhoopYesterday: number; ours: HoldoutSide; naive: HoldoutSide };
  markers: { profileChangedDays: number; profile?: Record<string, number>; recomputeRuns: string[]; staleFeatureDays: number;
    /** Days that would be compared but were scored from a synced night (ADR 0015 D13). */
    waitingForExportDays: number;
  };
  days: HoldoutDay[];
}

export interface HoldoutVersion {
  version: string;
  status: string;
  activatedAt?: string;
  retiredAt?: string;
  windowFrom?: string;
}

export interface HoldoutFeed {
  lastWhoopDay?: string;
  lastGarminDay?: string;
  lastScoredDay?: string;
  lastWhoopImport?: string;
  lastGarminImport?: string;
  lastRecompute?: string;
  recomputeNeeded: boolean;
  whoopEnd: string;
}

// Today screen (stage 1b-2a, ADR 0014): GET /api/athletes/{id}/today
export type TodayState = 'FRESH' | 'MISSING' | 'STALE' | 'NO_DATA' | 'NO_MODEL';
export type Band = 'GREEN' | 'YELLOW' | 'RED';

export interface TodayReason {
  reason: string;
  detail?: string | null;
}

export interface TodayContribution {
  feature: string;
  value?: number | null;
  points?: number | null;
  measured?: number | null;
  baseline?: number | null;
  percentVsBaseline?: number | null;
  typical?: number | null;
}

export interface StrainTarget {
  low: number;
  high: number;
  band: Band;
  basisDays: number;
  windowDays: number;
  lowPercentile: number;
  highPercentile: number;
}

export interface TodayDay {
  date: string;
  recoveryPct?: number | null;
  band?: Band | null;
  recoveryLowerConfidence: boolean;
  recoveryReasons: TodayReason[];
  strain?: number | null;
  strainLowCoverage: boolean;
  strainReason?: string | null;
  strainTarget?: StrainTarget | null;
  sleepPerformancePct?: number | null;
  sleepNeedMin?: number | null;
  sleepReason?: string | null;
  contributions: TodayContribution[];
  needsRecompute: boolean;
  drift: boolean;
  profileChanged: boolean;
  /** The night came from a Garmin sync: breathing rate is Garmin's live value, so recovery is approximate (ADR 0015 D12). */
  liveBreathing?: boolean;
}

export interface Today {
  today: string;
  timezone: string;
  state: TodayState;
  modelVersion?: string | null;
  lastDataDate?: string | null;
  /** Only ever today's row (date === today). */
  day?: TodayDay | null;
  /** The newest scored day before today, only when stale; always shown with its date. */
  lastScored?: TodayDay | null;
}

// Trends screen (stage 1b-2b, ADR 0016): GET /api/athletes/{id}/trends. Every value is null when not recorded.
export interface TrendsDay {
  date: string;
  rmssd?: number | null;
  rhr?: number | null;
  sleepMinutes?: number | null;
  /** Edwards daily load: 0 is a recorded rest day, null is unknown. */
  dayLoadEdwards?: number | null;
  recoveryPct?: number | null;
  band?: Band | null;
  strain?: number | null;
  strainLowCoverage: boolean;
  sleepPerformancePct?: number | null;
  sleepNeedMin?: number | null;
}

export interface Trends {
  modelVersion?: string | null;
  featureVersion?: string | null;
  /** First day asked for (the load warm-up included) and the last (today in the athlete's timezone). */
  from: string;
  to: string;
  /** First day with overnight HRV anywhere in the athlete's data. */
  firstHrvDate?: string | null;
  historyDays: number;
  days: TrendsDay[];
}

/** Garmin connection (ADR 0011). Never carries the token or anything from Garmin. */
export type GarminState = 'NOT_CONFIGURED' | 'NOT_CONNECTED' | 'CONNECTED' | 'RECONNECT_NEEDED';

export interface GarminStatus {
  state: GarminState;
  /** A stored credential exists, so Disconnect is offered even while sync is not configured. */
  stored: boolean;
  connectedAt?: string | null;
  tokenRefreshedAt?: string | null;
  /** A fixed code such as AUTH_REJECTED or KEY_CHANGED. */
  lastError?: string | null;
}

export interface GarminConnectResult {
  status: 'CONNECTED' | 'MFA_REQUIRED';
  mfaId?: string | null;
}

/** One Garmin sync run (ADR 0015 D6). Holds no Garmin data. */
export interface GarminSyncRun {
  id: number;
  trigger: 'MANUAL' | 'MORNING';
  status: 'RUNNING' | 'RETRY_WAIT' | 'SUCCEEDED' | 'FAILED';
  attempt: number;
  firstDay: string;
  lastDay: string;
  startedAt: string;
  finishedAt?: string | null;
  nextRetryAt?: string | null;
  /** A fixed code such as GARMIN_UNAVAILABLE or AUTH_REJECTED. */
  errorCode?: string | null;
  importBatchId?: number | null;
  rowsInserted?: number | null;
  recomputed: boolean;
  /** Parts Garmin had no data for, e.g. "hrv:2026-11-17". */
  missing: string[];
}

/** The "Last sync" line and the Today banner (ADR 0015 D9). Fixed codes and times only. */
export interface GarminSyncStatus {
  connection: 'NOT_CONFIGURED' | 'NOT_CONNECTED' | 'CONNECTED' | 'RECONNECT_NEEDED';
  lastSuccessAt?: string | null;
  lastSuccessThrough?: string | null;
  latestStatus?: GarminSyncRun['status'] | null;
  latestErrorCode?: string | null;
  latestAt?: string | null;
  nextRetryAt?: string | null;
  latestTrigger?: GarminSyncRun['trigger'] | null;
  morningEnabled: boolean;
  /** "07:00:00", in the athlete's timezone. */
  morningTime: string;
}

/** "Check against export": what a sync would add or change on days already imported. Nothing is kept. */
export interface GarminCheckDifference {
  table: string;
  day: string;
  record: string;
  column?: string | null;
  usedByScores: boolean;
  outcome: 'DIFFERENT' | 'MISSING_IN_SYNC' | 'ONLY_IN_SYNC' | 'NEW_RECORD';
}

export interface GarminCheckReport {
  from: string;
  to: string;
  tables: Record<string, { inserted: number; duplicates: number; skipped: number }>;
  differences: GarminCheckDifference[];
  differencesUsedByScores: number;
  missing: string[];
  warnings: string[];
  /** Where in Garmin's live sleep answer the stored export values are: field paths and counts, never values. */
  sleepFieldSearch?: {
    column: string;
    nights: number;
    candidates: { path: string; matches: number; nights: number; meanAbsDiff: number }[];
  }[];
}

/** Plans and planned sessions (stage 2-1a, ADR 0019). */
export type Demand = 'KEY' | 'SUPPORTING' | 'EASY';
export type SessionStatus = 'PLANNED' | 'DONE' | 'SKIPPED' | 'REPLACED';
export type PlanStatus = 'DRAFT' | 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';

export interface Plan {
  id: number;
  athleteId: number;
  name: string;
  origin: 'GENERATED' | 'MANUAL' | 'IMPORTED';
  status: PlanStatus;
  startDate: string;
  endDate: string;
}

export interface PlanInput {
  name: string;
  startDate: string;
  endDate: string;
  status?: PlanStatus;
}

export interface SessionTypeInfo {
  code: string;
  defaultDemand: Demand;
}

export interface PlannedSession {
  id: number;
  athleteId: number;
  planId?: number | null;
  date: string;
  sessionType: string;
  demand: Demand;
  title: string;
  description?: string | null;
  targetDistanceKm?: number | null;
  targetDurationMin?: number | null;
  estStrain?: number | null;
  status: SessionStatus;
  notes?: string | null;
  replacesSessionId?: number | null;
  changedBySuggestionId?: number | null;
  /** Part of a taper: the engine suggests only reductions for it (ADR 0022). */
  taper?: boolean;
}

export interface SessionInput {
  planId?: number;
  date: string;
  sessionType: string;
  demand?: Demand;
  title?: string;
  description?: string;
  targetDistanceKm?: number;
  targetDurationMin?: number;
  estStrain?: number;
  status?: SessionStatus;
  notes?: string;
  taper?: boolean;
}

// The rules engine's suggestions (stage 2-3, ADR 0022).
export type SuggestionAction = 'KEEP' | 'REDUCE' | 'SWAP' | 'REPLACE' | 'MOVE' | 'ADD';
export type SuggestionStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EDITED' | 'EXPIRED';

/** One plain reason: a code and its numbers (for a translation) and the English text. */
export interface SuggestionReason {
  code: string;
  text: string;
  params?: Record<string, unknown>;
}

/** What a session becomes, in the shape the plan API takes. */
export interface SessionChange {
  planId?: number | null;
  date: string;
  sessionType: string;
  demand: Demand;
  title?: string | null;
  description?: string | null;
  targetDistanceKm?: number | null;
  targetDurationMin?: number | null;
  estStrain?: number | null;
  status?: SessionStatus | null;
  notes?: string | null;
  taper?: boolean | null;
}

export interface Suggestion {
  id: number;
  athleteId: number;
  plannedSessionId?: number | null;
  counterpartSessionId?: number | null;
  forDate: string;
  action: SuggestionAction;
  before: { session: PlannedSession; counterpart?: PlannedSession };
  after: { session: SessionChange; counterpart?: SessionChange };
  reasons: SuggestionReason[];
  confidence: 'LOW' | 'MEDIUM' | 'HIGH';
  status: SuggestionStatus;
  coachNote?: string | null;
  rulesVersion: string;
  settingsVersion?: number | null;
  signalsVersion?: string | null;
  engineRunDate?: string | null;
  decidedBy?: string | null;
  decidedAt?: string | null;
  createdAt: string;
}

export interface SuggestionsToday {
  date: string;
  pending: Suggestion[];
  healthMessages: SuggestionReason[];
}

export interface EngineRun {
  engineRunDate: string;
  rulesVersion: string;
  created: number;
  kept: number;
  expired: number;
  pending: Suggestion[];
  healthMessages: SuggestionReason[];
  notes: string[];
}

export interface DecisionOutcome {
  suggestion: Suggestion;
  changed: PlannedSession[];
}

export interface SessionRevision {
  id: number;
  sessionId: number;
  changeKind: 'CREATE' | 'EDIT' | 'DELETE';
  before?: PlannedSession | null;
  after?: PlannedSession | null;
  changedBy?: string | null;
  changedAt: string;
}

// Spreadsheet import of a plan (stage 2-1a PR 2, ADR 0019). Preview saves nothing; the same file is sent again to import.
export interface PlanImportRow {
  row: number;
  date?: string | null;
  sessionType?: string | null;
  demand?: Demand | null;
  title?: string | null;
  workout?: string | null;
  distanceKm?: number | null;
  durationMin?: number | null;
  notes?: string | null;
  errors: string[];
  warnings: string[];
}

export interface PlanImportPreview {
  canImport: boolean;
  fileErrors: string[];
  rowCount: number;
  errorCount: number;
  warningCount: number;
  planId?: number | null;
  planName?: string | null;
  planStart?: string | null;
  planEnd?: string | null;
  newPlanStart?: string | null;
  newPlanEnd?: string | null;
  rows: PlanImportRow[];
}

export interface PlanImported {
  imported: number;
  planId: number;
  stretchedPlan: boolean;
}

// Check-in (stage 2-1b, ADR 0020). `scope` is what the answers are about: a planned session, an activity, or the whole day.
export type CheckinScope = 'session' | 'activity' | 'day';

export interface Checkin {
  id: number;
  athleteId: number;
  athleteName: string;
  date: string;
  scope: CheckinScope;
  plannedSessionId: number | null;
  activityId: number | null;
  rpe: number | null;
  soreness: number | null;
  niggleLocation: string | null;
  niggleSeverity: number | null;
  niggleResolved: boolean;
  injury: boolean;
  illness: boolean;
  note: string | null;
  source: 'MANUAL' | 'GARMIN_SEED';
  onBehalf: boolean;
  createdAt: string;
}

export interface CheckinActivityOption {
  id: number;
  sport: string;
  startAt: string;
  durationS: number | null;
  distanceM: number | null;
}

export interface CheckinSessionOption {
  id: number;
  title: string;
  sessionType: string;
  demand: string;
  status: string;
}

export interface CheckinOptions {
  today: string;
  date: string;
  timezone: string;
  activities: CheckinActivityOption[];
  sessions: CheckinSessionOption[];
  current: Checkin[];
  locations: string[];
  maxBackdateDays: number;
}

export interface CheckinInput {
  date?: string;
  plannedSessionId?: number;
  activityId?: number;
  rpe?: number;
  soreness?: number;
  niggleLocation?: string;
  niggleSeverity?: number;
  niggleResolved: boolean;
  injury: boolean;
  illness: boolean;
  note?: string;
}

// Adaptive engine signals (stage 2-2, ADR 0021): GET /api/athletes/{id}/signals. A missing number is absent, never 0.
export interface ToleranceOverrideValue {
  kmPerWeek?: number | null;
  note?: string | null;
  since?: string | null;
}

export interface ToleranceSignal {
  kmPerWeek?: number | null;
  /** computed | override | none (no running in the last 12 months) */
  source: 'computed' | 'override' | 'none';
  computedKmPerWeek?: number | null;
  peakKmPerWeek?: number | null;
  peakFrom?: string | null;
  peakTo?: string | null;
  cleanWindows: number;
  flaggedWindows: number;
  interruptedWeeks: number;
  decayWeeks: number;
  decayFactor: number;
  decayedKmPerWeek?: number | null;
  chronicKmPerWeek?: number | null;
  capKmPerWeek?: number | null;
  capped: boolean;
  override?: ToleranceOverrideValue | null;
}

export interface RunningSignal {
  shortWindowDays: number;
  shortKm: number;
  shortMinutes: number;
  longWindowDays: number;
  longKm: number;
  longMinutes: number;
  longWeeklyAvgKm: number;
}

export interface DaySignals {
  load: {
    method: string;
    daily?: number | null;
    acute?: number | null;
    chronic?: number | null;
    acwr?: number | null;
    running: { daily?: number | null; acute?: number | null; chronic?: number | null; acwr?: number | null };
  };
  foster: { windowDays: number; knownDays: number; weekLoad?: number | null; monotony?: number | null; strain?: number | null };
  running: RunningSignal;
  readiness?: {
    recoveryPct?: number | null;
    band?: Band | null;
    trendShort?: number | null;
    trendShortDays: number;
    trendLong?: number | null;
    trendLongDays: number;
    bandStreakDays: number;
    nonGreenStreakDays: number;
    beforeHrv: boolean;
  };
  sleep?: { windowDays: number; knownNights: number; debtMin?: number | null; nightsOfNeed?: number | null };
  subjective?: {
    checkins: number;
    dayRpe?: number | null;
    maxSessionRpe?: number | null;
    soreness?: number | null;
    illness: boolean;
    injury: boolean;
    illnessDaysLast7: number;
    injuryDaysLast7: number;
    niggles: { location: string; since: string; persistDays: number; severity?: number | null }[];
    flagged: boolean;
  };
  sessions?: { maxDemand?: string | null; planned: { id: number; type: string; demand: string; estStrain?: number | null }[] };
  tolerance?: ToleranceSignal;
}

export interface StoredSignals {
  date: string;
  signalsVersion: string;
  settingsVersion: number;
  signals: DaySignals;
  computedAt: string;
}

export interface ToleranceOverrideRow {
  id: number;
  kmPerWeek?: number | null;
  note?: string | null;
  createdBy?: string | null;
  createdAt: string;
}

export interface ToleranceView {
  date?: string | null;
  tolerance?: ToleranceSignal | null;
  running?: RunningSignal | null;
  overrides: ToleranceOverrideRow[];
}

// Settings screen (stage 2-5, ADR 0024).
export type SettingValue = number | string | boolean;

export interface SettingEntry {
  path: string;
  value: SettingValue;
  defaultValue: SettingValue;
  rationale: string;
  group: string;
  kind: 'INTEGER' | 'DECIMAL' | 'BOOLEAN' | 'CHOICE';
  unit: 'days' | 'weeks' | 'nights' | 'share' | 'ratio' | 'factor' | 'none';
  min?: number | null;
  max?: number | null;
  choices?: string[] | null;
}

export interface SettingsCurrent {
  version: number;
  note?: string | null;
  createdAt: string;
  values: SettingEntry[];
}

export interface SettingsVersion {
  version: number;
  note?: string | null;
  createdAt: string;
  createdBy?: string | null;
  changes: { path: string; from?: SettingValue | null; to?: SettingValue | null }[];
}

export interface SettingsProblem {
  path: string;
  code: string;
  params: Record<string, string | number>;
}

export interface SettingsSaveResult {
  saved: boolean;
  version: number;
  athletes: { athleteId: number; name: string; failedStep?: 'SIGNALS' | 'SUGGESTIONS' | null; pending: number }[];
}

export interface FixedGroup {
  group: 'module1' | 'holdout' | 'app';
  items: { key: string; value: string }[];
}
