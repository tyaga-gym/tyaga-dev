# DUP v2: complete audit repairs and UI wiring

> Execution: bounded native subagents, disjoint write scopes, integration and final verification by lead.

**Goal:** Finish the confirmed DUP v2 follow-ups while preserving existing journals, offline state, older routines and the in-progress v3 removal.

**Existing state:** Feature branch `feat/journal-tabs` is intentionally dirty. Earlier edits removed David Laid DUP v3 and repaired v2 history deduplication, bilateral tonnage, deload recognition, preview parity, dynamic week guidance and load hints. Preserve these changes. Unrelated biomechanical/platform v3 code stays. No deployment, remote migrations, user-data edits, dependencies or broad rewrites.

## Task 1 — Closed nutrition days

Own `src/components/AdaptiveNutritionPanel.tsx`; new focused tests/e2e for closed-day persistence. Add a labelled native `День закрыт` control; load it on date/edit changes, persist `dayClosed`, and keep partial and closed states semantically consistent. Explain that 400–799 kcal is eligible only for a fully logged closed day and values below 400 remain excluded. Preserve legacy entries and low-calorie safeguards. Test save, reload/edit, partial state and estimator inclusion/exclusion through real behavior.

## Task 2 — Analytics parity and coverage

Own `src/domain/HypertrophyAuditEngine.ts`, `src/components/HypertrophyAuditCard.tsx`, `src/components/SmartCoachPanel.tsx`, and `src/domain/SmartCoach.ts` only if needed to expose existing report data; new focused tests. Surface low explicit RIR coverage with plain explanatory text, without treating missing RIR as failure. Pass actual energy status into planned program audits. Compare planned/actual audit paths for per-side weighting and ROM; use the same owning helpers for comparable sets and retain intentional planned-vs-completed differences. Regressions must cover deficits, unilateral/bilateral execution, ROM and coverage threshold behavior.

## Task 3 — DUP v2 domain boundaries

Own `src/domain/LaidDupPlan.ts`, `src/domain/LaidV2Log.ts`, `src/domain/TrainingProgram.ts`; new focused tests. Fix measured-rest normalization so valid independent rest provenance survives a discarded implausible set-duration start without trusting malformed values. Make omitted energy status conservative and explicit; ensure no unconditional surplus assumption upgrades TM. Use the account's biomechanics profile consistently in preview/start/TM review when no override is provided. Preserve no-history offline behavior and explicit overrides. Do not weaken paired-evidence, rest, calibration, pain or week-boundary guards. Validate forecast/preview/start parity and explicit-RIR rules.

## Task 4 — Workout RIR and stop-set UX

Own `src/components/WorkoutView.tsx`, `src/lib/types.ts` only for provenance fields, `src/domain/IntraSessionAutoregulator.ts` if required, and `src/styles/screens/workout.css` if it exists/needed; new uniquely named tests/e2e. Add a small optional explicit-RIR picker for v2 top sets using existing edit flow or native controls. Closing/skipping without RIR must remain possible and must not fabricate observed RIR. Record `droppedBy: "stop_set"` for automatically dropped future sets so history explains the removal, preserving done/started/warmup set identity. Coordinate the metadata schema with Task 3 before edits to normalization. Prefer focused extraction only if it reduces existing duplication.

## Task 5 — Compatibility and trend review

Own `src/domain/BodyweightTracker.ts`, new compatibility tests, and `docs/superpowers/plans/2026-12-17-dup-v2-compatibility.md`. Trace v1 persisted routines, normalization, fixtures, migrations and UI entry points. Remove only dead v1-facing code proven unnecessary; retain reader/execution compatibility when no safe migration exists, and state a clear removal condition. Trace `getTrend` callers; deprecate legacy EMA explicitly or unify through the adaptive path only if contracts and existing public callers are preserved. Do not touch Tasks 1–4 production files without handing the change upward.

## Integration and acceptance

Each implementer reads current files and session provenance before edits, runs the nearest regression first, adds meaningful coverage where absent, and reports exact focused test output and remaining issues. Tests may be authored concurrently, but build/E2E and broad formatters are lead-owned. Any shared-file or scope expansion is handed to lead first.

Lead reviews each diff and integrates cross-scope metadata. Then run fresh `npm run typecheck`, `npm run typecheck:tests`, `npm run lint -- --max-warnings=0`, `npm test`, `npm run build`, `npm run check:migrations`, and relevant Playwright scenarios after that build. The UI checks cover closed-day persistence, optional/explicit RIR completion, workout resume/save, DUP schedule and coverage rendering. Do not update snapshots or weaken assertions merely to pass. Review final diff and residual David Laid v3 references before reporting results.
