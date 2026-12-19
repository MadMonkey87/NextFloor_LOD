# Development roadmap

Proposed directions, not committed features or release dates. The main goal is predictable performance on complex plans, including slower mobile devices, without sacrificing the native viewer.

## 1.0.0 — baseline
- Four cumulative display modes, automatic classification and overrides.
- Native/custom fallbacks and optional replacement GLBs.
- Floor/room-aware lazy loading.
- Shared bounded download queue, preference for currently wanted jobs, transient retry, batched rebuilds and loading progress.
- Persisted mode preference, English/German localization, optional validated JSON configuration, diagnostics and native recovery.
- Portable regression tests and CPU microbenchmark. Live HA acceptance remains outstanding.

## 1.1 — measurable loading and lifecycle improvements (recommended first)
- Collect a public, synthetic reference scene and repeatable cold/warm browser benchmarks (including mobile). Record time to first usable view, request counts, queued/active/stale requests, frame time and rebuild counts; add GPU estimates only where measurable.
- Upgrade the existing wanted/not-wanted queue preference to stable visibility/focus-based priorities; deduplicate or reuse only where this preserves host cache/promise semantics. Measure the impact of floor switches with pending downloads.
- Investigate safe handling of stale queued work. Do not reject/resolve null merely to cancel a job: the host may cache failure. If a safe re-request contract cannot be established, reprioritize instead of cancelling.
- Inspect renderer and cache ownership; measure retention before attempting GPU resource unloading. No disposal of shared assets that another viewer/object still references.
- Improve diagnostics of actual chosen representations (current floor counts are mode-only), cache/download lifecycle, and error states. Provide a redacted diagnostic export that omits private identifiers.
- Acceptance: no regressions to structural geometry, cold-load gating, replacement transitions, native synchronous behavior or rollback; compare measurements to baseline.

## 1.2 — camera-aware LOD
- Keep the four manual cumulative visibility levels; add an optional adaptive representation policy, potentially surfaced as an Auto preset.
- Choose simplified/detail representations using projected screen size, camera distance and frustum/floor/room context. Define thresholds in the context of NextFloor's actual camera projection rather than assuming perspective-only distances.
- Include hysteresis, minimum dwell time and capped update frequency; recompute only when classifications change. Preserve structural and interactive exceptions, when selected/edited, and explicit per-model overrides.
- Prioritize projected-visible GLBs and use hysteresis for prefetching nearby rooms; do not indiscriminately load hidden floors.
- First prototype on synthetic geometry against supported hooks, with no per-frame full scene rebuild. Make it opt-in until measured and tested.
- Acceptance: moving/zooming the camera does not cause repeated switching, stutter or misplaced objects. Existing manual modes and configurations behave unchanged by default.

## 1.3 — adaptive performance policy
- Rolling frame-time measurement with separate target budgets per device profile; do not treat a frame-rate cap or idle rendering as poor performance.
- Gradually adapt detail thresholds and loading concurrency where useful. Provide manual override and an off switch.
- Separate persistent preferences by viewer/profile only if a clear migration path exists; persistence of the selected mode is already implemented.
- Evaluate optional rendering features (shadows, resolution/lighting) only with an appropriate host API and clear ownership boundaries.
- Acceptance: no oscillation under fluctuating load, and demonstrable benefit on repeatable scenes.

## 1.4 — configuration and object controls

Release candidate 1.4.0. The local editor supports level assignments, ordered fallback and replacement rules, optional geometry reference checks, config import/export and precedence guidance. Per-object camera thresholds, hold times and opt-outs are available in this candidate. The optional debug overlay groups anonymous representation counts by reason. Named presets support automatic desktop, tablet and phone selection with a browser override. Optional inspection follows the native selection in simplified modes. Live acceptance remains open.

- Visual editor for level assignments, fallback/replacement rules and per-object LOD policies; reuse the existing JSON schema/validation.
- Provide config import/export and a clear explanation of rule precedence. Keep external JSON usable without the editor.
- Optional per-device profiles, configurable presets, temporary detailed inspection of selected objects.
- Privacy-friendly LOD debug overlay showing actual representation and reason (mode, scope, override, missing fallback).

## 1.5+ — deeper integration
- Coordinate a supported NextFloor extension API for filtering, representation selection, renderer lifecycle and asset streaming to replace fragile private hooks.
- Investigate instancing or batching repeated *static* models. Do not merge independently interactive/animated/entity-bound objects where identity or behavior would be lost. Profile draw calls and GPU memory before implementing.
- Investigate host-compatible GLB optimizations/LOD generation as a separate optional asset tool, not mandatory runtime processing.
- Consider publish/distribution improvements (release automation, compatibility matrix, possible HACS packaging) after agreement with the upstream maintainer.

Priorities can change based on profiling. Prefer a small, verified improvement over a large new feature built on undocumented assumptions.
