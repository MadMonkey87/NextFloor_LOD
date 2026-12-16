# Changelog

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
