# Testing and release checklist

## Local checks (no Home Assistant required)

Use Node.js 22 or newer from the repository root:

```sh
npm run build
npm test
npm run benchmark
```

There are no npm dependencies. CI runs the build, verifies generated JS/schema files have not drifted, runs tests and runs the benchmark on Node 22 and 24. In a Git checkout, inspect `git diff` after building. The generated distribution file must reflect the checked-in source.

Regression test coverage includes validated config, classification, fallback geometry, scope, controls and localization, installation, request retries, synchronous operation and rollback. Read the actual tests before changing assumptions. The synthetic benchmark covers classification, box construction and a simulated adaptive policy replay.

## Live setup

Target NextFloor 0.39.6 for 1.4.0 acceptance. Confirm the actual frontend version in diagnostics. The isolated method checks do not cover the live panel, renderer or GLB parser.

Use a test Home Assistant installation or a disposable NextFloor demo plan made with synthetic identifiers. Do not experiment on the only production plan. Record plugin version, actual NextFloor frontend version, browser/device and test date.
- First run NextFloor natively without the plugin and record baseline behavior.
- Copy the standalone JS from the build to HA's /config/www/. Confirm that /local/NextFloor_LOD_v1.4.0.js returns the expected file in the browser. Disable previous plugin versions before enabling it in NextFloor.
- Start with no optional config files, then add copies of the example JSON with the .example suffix removed. Use separate test config for overrides. Missing optional files (404/410) are permitted; invalid JSON/schema/network errors should not silently produce a partially configured viewer.
- Hard-reload with fresh browser cache for cold-load cases. Verify both desktop and a slower mobile device where possible.
- Do not assume registration success implies the rendering hook is active: inspect `NextFloorLODStatus()` and the actual scene.

## Manual smoke matrix

| Case | Expected result |
| --- | --- |
| Temporary inspection | With `inspectSelected` on, select a simplified item and a replacement in turn. Verify the original mesh request, selection retention, previous fallback restoration and unchanged mode. Clear selection, change room and floor, check Full with adaptive enabled and test rollback while a model is loading. Repeat with the option off. |
| Device presets | Map a phone and tablet to different presets. Verify the active preset and download limit after reload, rotate without switching, then set and clear a browser override. Confirm the saved mode survives and the redacted export omits preset names. |
| Debug overlay | Enable `debugOverlay` with progress off. Verify anonymous counts on mode, room, zoom and replacement changes. Check that camera gestures still work, the progress bar can coexist, and disable/dispose removes the overlay. |
| Per-object camera settings | In adaptive Full, compare equally sized, eligible models with different pixel thresholds, a zero hold and an opt-out. Check zoom, room switches and selection. Disable adaptation globally and verify normal Full behavior. |
| Four modes | Floorplan retains architecture/fixed fixtures, Furniture adds only eligible furniture, Details adds eligible accessories/devices, Full uses originals within focus. |
| Cold load in Floorplan/Furniture | Selected mode persists and excluded custom GLBs are not fetched unnecessarily; no flash of the full room. Native/structural exceptions are allowed. Check the Network panel. |
| Cold load in Full | Eligible details appear as ready, with intended fallback geometry while loading. |
| Scope switching | Change rooms/floors quickly; test single, dim and stacked floor modes. Geometry remains at the original elevation; hidden floors do not trigger unintended detailed GLBs. |
| Native/structural objects | Stairs, openings, floor cutouts, fixed fixtures and interactive pack items retain functional behavior. Check covers, lights, parking and object controls without issuing unintended real-world commands (use demo entities). |
| Fallback representations | Native primitives, eligible static pack parts, boxes, custom geometry and replacement meshes align in position, rotation, mirror and mounting height. Replacement appears without double geometry. |
| Invalid/missing geometry | Invalid config is rejected; unsafe implicit mounts retain native geometry. |
| Queue/retry | With uncached models, active requests stay within limit; transient source errors retry, free the slot during backoff and eventually surface failure. A malformed GLB must not cause an infinite retry. |
| Progress | Counts reflect wanted unique mesh IDs and placement, update after scope changes, show failed/delayed state and disappear when complete. |
| Native operations | Initial fit, building update, pack changes, floor switches, animated objects and native controls remain responsive. |
| Localization | German/English follow HA/browser preference; unsupported locales fall back to English. Technical mode values stay in English. |
| Rollback | Invoke NextFloorLODDisable(); original controls/geometry return, pending timers do not mutate disposed viewers. Deactivate plugin and reload for permanent disable. |
| Compatibility | Tested frontend reports verified; a tested simulation of an unknown version with compatible hooks runs silently and reports unverified. Missing/unwritable hooks fail safely without hiding native controls. Do not alter live host code to force an incompatible installation. |
| Multiple viewers | Reopen panel/view, navigate away, test supported embedded views; no duplicate dropdowns, uncontrolled retries or broken native view. |

## Browser performance comparisons

Use the same synthetic plan, view, browser/device, network profile and settings in each baseline/plugin run. Repeat several times and report variability, cold and warm cache separately. Measure:
- time to first usable view and to completion of wanted assets;
- request count/bytes, peak concurrency, stale work and retry count;
- frame time/FPS while interacting (exclude intentionally idle periods);
- rebuild frequency, scene/renderer counters when exposed, and memory retention across repeated view changes.

The plugin status output is useful but not a complete profiler. Use browser DevTools Network/Performance and actual scene verification. Do not confuse synthetic CPU timings, download bytes or "ready" mesh counts with rendering FPS/VRAM.

## Release gate

- All portable checks pass and generated files are reproducible.
- Complete the live smoke matrix; document tested browser/host versions and any exceptions.
- Inspect the entire release archive (including examples, tests, screenshots and generated JS) for private plans, personal configuration, entities, proprietary assets, local paths or tokens. Keeping the existing MIT authorship is intentional.
- Check distribution and compatibility expectations with the NextFloor maintainer before a public release. Keep this plugin independent; do not imply official support or HACS availability without verification.
- Update README, changelog and consistent release version references when actually releasing. Keep schemaVersion compatible or provide a migration.

## 1.1 loading checks

Run the [synthetic browser comparison](benchmarks/README.md) on desktop and mobile. In HA, switch floors and rooms with requests pending, then repeat with a warm cache and two viewers. Check that active transfers finish, queued focus work starts first and shared models still appear after one viewer closes. Compare scoped representation counts with parked vehicles and replacement fallback transitions. Inspect `NextFloorLODExport()` for private data before sharing it. Record renderer geometry and texture counts when available before and after repeated switches and disposal. Avoid interpreting counts as GPU bytes.

## 1.2 camera checks

1. Run the standard smoke checklist with adaptive detail disabled. Repeat Full with the README example enabled. Check camera availability after the first rendered frame.
2. Start cold with a focused floor. Confirm synchronous fit, structural geometry and the first fallback-to-detail transition. Inspect network requests for off-screen and hidden models.
3. Pan, orbit, walk, resize and zoom slowly across the threshold. Watch adaptive sample and change counts. Idle frames and small zoom reversals should cause no additional adaptive rebuilds.
4. Select and drag furniture, test interactive items, then switch modes and floors while downloads are pending. Check mount height, mirroring and floor offsets. Test room prefetch at zero and 100 cm.
5. Disable during motion and leave the view. Verify native controls and rendering, with no delayed rebuilds. Record mobile and desktop frame times separately.

## 1.2.1 motion check

With adaptive detail enabled and a warm cache, record `NextFloorLODStatus()[0].adaptive.changes` after the initial fit. Zoom continuously across a threshold for several seconds. Confirm the count stays constant during motion, including when reversing direction. Stop beyond the threshold and check for a change after the 600 ms idle delay and any remaining dwell time. Repeat with `idleMs` set to zero for comparison.

## 1.3 performance profiles

Run `npm run benchmark` to compare the same 64-model scene across profiles. The replay injects 48 moving frames at 34 ms intervals with 26 ms of simulated synchronous work. Expect zero changes during movement, followed by one desktop update after settling. The desktop profile retains 32 detailed models and a three-request ceiling. Mobile and off retain 64 and four. These counts describe a simulated load trace.

In HA, repeat the same camera path with off, desktop, mobile and auto. Record the resolved profile, frame and render medians, step, effective threshold, active requests and rebuild counts. Check idle tabs, a capped display, intermittent spikes and sustained load followed by recovery. Verify a second viewer can use remaining shared slots. Switch away from Full and disable while requests are queued. Confirm the original limits return and no transfers are cancelled.

## 1.3.2 detail hold

With Full and adaptive enabled, leave a detailed model in view for ten seconds. Zoom out past the simplification threshold. With defaults, expect a fallback about 3.6 seconds after motion stops. Repeat and zoom back in within two seconds. Confirm no intermediate downgrade. Check that switching floors, changing mode or disposing the viewer during a pending hold does not bring back stale objects.
