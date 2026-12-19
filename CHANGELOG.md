# Changelog

## 1.4.0 — Release candidate

Live Home Assistant acceptance is pending. Existing schema version 1 configurations remain compatible.

- Add opt-in temporary inspection of the selected in-focus item in simplified display modes.
- Update the reviewed NextFloor viewer reference to 0.39.6 and retain recognition of 0.39.0. Both configuration files retain schema version 1.
- Add optional device presets for camera, loading and performance settings with a browser override and local editor controls.
- Add an optional English/German debug overlay showing anonymous representation counts and decision reasons.
- Add a local configuration editor for assignments, fallback rules, mesh replacements and optional geometry checks.
- Support exact object IDs under `adaptive.objects` for individual camera thresholds, detail hold times and opt-outs. Existing configurations require no migration.

## 1.3.2 — Keep detail after zooming out

- Keep untested frontend versions visible in diagnostics without a console warning.
- Hold detailed models for three seconds after the first camera sample requesting simplification. Returning to detail cancels the pending change. Configure `adaptive.detailHoldMs` from 0 to 60000 ms.
- Keep the existing camera settling and minimum dwell settings. No configuration migration is needed.

## 1.3.0 — Optional adaptive performance profiles

- Add desktop, mobile and automatic frame budgets with an optional manual target. Existing configurations keep the policy off.
- Adjust detail and per-viewer download limits gradually under sustained load. Preserve camera settling, the shared concurrency ceiling and in-flight requests.
- Add per-viewer policy diagnostics and a repeatable synthetic motion replay.

## 1.2.1 — Camera settling delay

- Keep the current detail during camera movement. Wait for 600 ms of stillness by default, including when a previous dwell timer is pending. Set `adaptive.idleMs` to zero to restore interval-only sampling.
- Preserve the initial fitted view and native synchronous rebuilds.

## 1.2.0 — Optional camera-aware detail

- Add projected size and frustum checks for safe static models in Full, with hysteresis, a minimum dwell time and coalesced camera updates.
- Prioritize visible models and optionally load nearby room detail. Preserve the four display modes and schema version 1.
- Add camera diagnostics and synthetic coverage for zoom, perspective, orthographic projection, first fit, live selection and rollback.

## 1.1.0 — Loading and diagnostics

- Prioritize queued requests across viewers by floor and room focus while preserving source promises.
- Report scoped representations, source failures, stale work and available renderer counters. Add a redacted diagnostic export.
- Add a synthetic browser benchmark for cold and warm floor switches. Existing configuration and display modes remain compatible.

## 1.0.0 — Initial release

- Four cumulative display levels: Floor plan, Furniture, Details and Full.
- Generic object classification, native pack fallbacks, custom geometry and replacement model rules.
- Scope-aware lazy loading, bounded concurrent downloads, retry of transient source failures and batched rebuilds.
- Model loading progress and English diagnostics.
- Capability-based compatibility checks, warnings for untested frontend versions, and automatic native-view recovery.
- English source and documentation, English/German UI localization with automatic language selection.
- Optional JSON configuration, editor schemas and persistent display preferences.
- Modular source, dependency-free single-file build, automated tests, CI workflow and synthetic benchmark.
- Distributed under the MIT License.
