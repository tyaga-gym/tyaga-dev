# SDD execution ledger

## Preflight scan

| Task | Shared file/interface | Finding | Ruling |
|---|---|---|---|
| Nutrition UI ↔ analytics | `AdaptiveNutritionPanel` state feeds `AdaptiveNutritionEngine`; `HypertrophyAuditCard` feeds `HypertrophyAuditEngine`; Smart Coach reads `WeeklyBiomechanicsReport` | No direct production file overlap. Tests may overlap only by shared domain fixtures. | Keep each implementation in its declared files; lead reconciles types after results. |
| DUP domain ↔ Workout UX | `LaidV2Log` owns `laidV2` normalization; `WorkoutView` writes set metadata and stop-set changes | Measured-rest and optional provenance shape can cross the boundary. | Domain lane owns normalization contract; Workout lane must inspect it and hand off any schema change before editing shared types. |
| Compatibility ↔ DUP domain | `PeriodizationRules` and persisted `RoutinePeriodization.version` are read by DUP code and fixtures | Removing v1 can strand persisted routines. | Compatibility lane performs read-only trace and retains a narrow reader unless tests prove safe removal. |
| Compatibility ↔ Bodyweight UI | `BodyweightModal` uses adaptive trend; legacy `getTrend` may be public | No safe deletion without caller and serialization review. | Prefer deprecation/documentation or a compatibility wrapper. |
| Every task ↔ dirty worktree | Existing v2 fixes and v3 deletions are uncommitted | New agents could overwrite user changes. | All agents read current files/diff; no reset/clean/broad formatter. |

## Rulings

- Ruling: keep the existing `feat/journal-tabs` checkout and shared worktree — the user explicitly authorized autonomous parallel changes and the branch already contains the intended dirty v2/v3 work; creating a clean worktree would risk omitting or reapplying those edits. Cost if wrong: concurrent edits are harder to isolate, so lead must review the complete diff and rerun all checks.
- Ruling: replace failed broad lanes with narrower fresh agents — three prior agents returned no result and made no production changes; narrower prompts reduce timeout/context risk. Cost if wrong: some optional UX may remain for lead to implement directly.

## Execution log

- Baseline focused suite: `npx tsx --test tests/laid-dup-v2.test.ts tests/laid-v2-adaptive.test.ts tests/tyaga-v5-nutrition.test.ts tests/biomechanics-audit.test.ts tests/smart-coach-v2.test.ts` — 81 passed, 0 failed.
- 2026-12-17: plan and Agent Note created; first parallel lanes started; three lanes later failed without result, no changes in their scopes. DUP domain lane remains active.

## Final audit evidence — 2026-12-18

### RED/GREEN regressions

| Regression | RED observation | GREEN change | GREEN evidence |
|---|---|---|---|
| Omitted energy status | DUP v2 TM/autoregulation treated missing energy evidence as an actionable non-unknown state | `unknown` is the conservative default across v2 option boundaries and energy multipliers | `tests/laid-v2-adaptive.test.ts` omitted-energy regression passes |
| Malformed rest timestamps | Invalid optional timestamps discarded an independently valid measured rest field | `LaidV2Log.normalize()` validates timestamps and measured rest fields independently | `tests/laid-v2-adaptive.test.ts` malformed-rest regression passes |
| Bound bodyweight cache precedence | Stale unbound cache could override the active cloud binding | Binding selects only its matching cloud snapshot; candidates parse independently | `tests/bodyweight.test.ts` binding, malformed-candidate, and no-fallback regressions pass |
| Nutrition sync & backup persistence (`dayClosed`, `creatineStopDate`) | `JournalBackup`, `NutritionRepository`, and `NutritionStore` stripped or allowed conflicting `dayClosed`/`creatineStopDate`/`partialLog` state | Added `drizzle/0019_nutrition_closed_creatine_stop.sql`, `db/schema.ts`, `NutritionRepository`, `JournalBackup`, and `NutritionStore` mutual exclusivity + pre-submit UI hint & sync-clobber guard | `tests/progress-enhancements.test.ts`, `tests/wave-c-nutrition-bodyweight.test.ts`, and `tests/e2e/nutrition-v5.spec.ts` pass |
| Planned vs actual hypertrophy audit parity | `HypertrophyAuditEngine.auditRoutines()` counted `6` sets instead of `3.7` on unilateral L/R and `shortened_partial` ROM sets | Extracted `setExecutionWeight(entry, set)` using `ExecutionIdentity.profile()` and shared it across `auditWorkouts()` and `auditRoutines()` | `tests/regional-volume.test.ts` parity test passes (`3.7 === 3.7`) |
| Explicit RIR provenance | `LaidV2Log.effectiveRir` was missing; `AnalyticsFacts`, `BiomechanicsEngine.topSetFeedback`, and `WorkoutView` intra-session autoregulation could read unconfirmed v2 `rir` | Added `LaidV2Log.effectiveRir(set)` and unified all domain/UI consumers | `tests/laid-v2-adaptive.test.ts` and `tests/smart-coach-v2.test.ts` pass |
| Stop-Set provenance & v2 top-set RIR UX | `WorkoutFlow.workingTotal` and `WorkoutView` deleted Stop-Set rows without provenance; no v2 top-set optional RIR selector | Added `SetEntry.droppedBy = "stop_set"` across types, validation, `WorkoutSession`, `WorkoutFlow`, `ManualSetEdits`, `SetPropagation`, `AnalyticsFacts`, `WorkoutView`, and `WorkoutDetailModal`, plus native optional v2 top-set RIR picker | `tests/stop-set-provenance.test.ts` and `tests/e2e/stop-set-and-top-rir.spec.ts` pass |
| SmartCoach pain banner & longLevers parity | `SmartCoachPanel.tsx` had replaced `painFlagsSummary` banner with `rirCoverageLow`; `dayExercisesPreview` & `TrainingProgram.withLaid` hardcoded `false` for `longLevers` | Restored `painFlagsSummary` alongside `rirCoverageLow` and wired `BiomechanicsProfileStore` `longLevers` into preview/start and `TodayDashboard` | `tests/e2e/fatigue-readiness-audit.spec.ts` and `tests/laid-dup-v2.test.ts` pass |
| `low-rir-coverage` signal suppression | `BiomechanicsEngine.analyzeWeek()` suppressed `low-rir-coverage` whenever another signal fired | Emits `low-rir-coverage` whenever `rirCoverageLow` holds, independent of other signals | `tests/biomechanics-audit.test.ts` mixed-signal regression passes |

### Verification

- `npm run typecheck`: passed (fresh post-final-code/test edits).
- `npm run typecheck:tests`: passed (fresh post-final-code/test edits).
- `npm run lint -- --max-warnings=0`: passed (fresh post-final-code/test edits).
- `npm run check:migrations`: passed (21 migration files; no unexpected duplicates).
- Full Node suite (`npm test`): 908 passed, 0 failed.
- `npm run build`: passed; client (`dist/client`) and worker artifacts built successfully.
- Playwright visual regression (`npm run test:e2e:visual`): 14 passed, 0 failed on final build.
- Playwright E2E runs:
  - `tests/e2e/stop-set-and-top-rir.spec.ts` (including 320×640 & 200% font-size layout checks): 2 passed, 0 failed (on final build).
  - Targeted 12-spec batch (`nutrition-v5`, `fatigue-readiness-audit`, `friends`, `profile-link`, `offline-and-set-prefill`, `supplements-and-coach`, `biomechanics`, `regional-volume`, `programs-design`, `laid-auto-maxes`, `laid-week-schedule`): 54/54 passed across those 11 specs (before CSS wrap update in `autoreg-and-insights.css` + `stop-set-and-top-rir.spec.ts` fix).
  - Core DUP/workout batch (`laid-dup-program`, `laid-week-schedule`, `workout-save-retains-draft`, `workout`): 73 passed, 0 failed (earlier build prior to CSS/cleanup edits).
- `npm run build:android`: not run (Android SDK / `gradle` / `adb` unavailable in this environment).
- Active David Laid v3 references were searched in `src`, `tests`, `server`, and `package.json`; no matches remain. Unrelated platform and biomechanics v3 modules remain present.
- Compatibility & trend review documented in `docs/superpowers/plans/2026-12-17-dup-v2-compatibility.md`.

### Deferred compatibility observations

- Legacy bodyweight input accepts inclusive `20..500` kg while adaptive TDEE calibration intentionally retains strict `>20 && <350` filtering pending a product contract.
- Synced/imported future bodyweight dates can still differ from ordinary entry date validation and adaptive/statistics `asOf` handling; a unified contract remains outside this audit scope.
