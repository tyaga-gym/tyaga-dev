# DUP v2 Compatibility & Trend Review (2026-12-17)

## 1. Persisted DUP v1 Routines & Upgrade Path

- **Schema / Validation (`src/domain/PeriodizationRules.ts`):** `PeriodizationRules.normalize()` accepts `version: "v1" | "v2"` and treats legacy routines missing `version` as `"v1"`. No destructive migration removes or rewrites user routines in D1 or local drafts.
- **Execution & UI Entry Points (`src/domain/LaidDupPlan.ts`, `src/domain/TrainingProgram.ts`, `src/components/LaidDupCard.tsx`, `src/components/LaidDupModal.tsx`, `src/components/LaidDupScheduleModal.tsx`, `src/domain/BiomechanicsEngine.ts`):**
  - Classic `v1` cycles still render, schedule, start workouts, and emit top-set audit feedback (`BiomechanicsEngine.auditLaidCycle`), while `LaidDupCard` offers explicit in-place upgrade via `LaidDupPlan.upgradeCycleToV2`.
  - **Removal condition:** `v1` reader/execution branches may be removed only after a telemetry-verified migration window confirms zero active `version: "v1"` (or unversioned) routines remain in D1 `routines` and `workouts` and existing `v1` fixture tests are retired or migrated.

## 2. Bodyweight Trend & Sync Cache Compatibility

- **Legacy `BodyweightTracker.getTrend(alpha = 0.25)` (`src/domain/BodyweightTracker.ts`):**
  - Marked `@deprecated` in favor of `BodyweightTracker.getAdaptiveTrend(creatineStartDate, creatineStopDate)`, which delegates to `AdaptiveTdeeEstimator.computeTrendWeight()` (Huber-EWMA + creatine start/stop masking) and is used by `src/components/BodyweightModal.tsx`.
  - **Callers traced:** No production UI components call `getTrend()` anymore (`BodyweightModal.tsx` uses `getAdaptiveTrend()`); remaining callers are legacy contract tests in `tests/bodyweight.test.ts` and `tests/audit-fixes.test.ts`. Retained until those public EMA contract tests are explicitly retired.
- **Cloud-binding Cache Isolation (`src/domain/BodyweightTracker.ts`, `src/services/BodyweightJournal.ts`, `src/state/BodyweightContext.tsx`):**
  - `BodyweightTracker.fromSyncedCache()` inspects `tyaga-bodyweight-bound:${accountId}` first; when a cloud binding exists, it reads only `tyaga-bodyweight-sync:${accountId}:cloud:${bound}` and returns an empty snapshot rather than leaking unbound/offline/legacy entries.
- **Deferred Compatibility Items (intentionally unchanged pending product contract):**
  - Legacy bodyweight storage/validation accepts `20..500` kg inclusive, whereas `AdaptiveTdeeEstimator.computeTrendWeight()` retains strict `> 20 && < 350` kg filtering so calibration and SmartCoach recommendations stay unchanged.
  - Ordinary `addEntry()` rejects future dates while imported/synced entries can carry valid future ISO dates; unifying `asOf` filtering across `getStats()`, `getAdaptiveTrend()`, and UI/SmartCoach views remains outside this audit scope.
