# NextFloor_LOD — repository instructions

## Purpose and baseline
- Standalone, unofficial NextFloor plugin for Home Assistant, MIT licensed.
- Start from version 1.0.0. The locally examined host frontend is NextFloor 0.39.0; private hooks may change. The live HA smoke test is still a release gate (see TESTING.md).
- The upstream project is https://github.com/therealMRBK/NextFloor. Do not bundle or patch its frontend in this repository.
- Preserve existing mode semantics and configuration compatibility unless a deliberate, documented migration is required.

## Development rules
- Work on ES modules in `src/`, never directly on the generated standalone JS or generated schemas.
- Keep the runtime dependency-free. Node.js 22+ is used for development; no npm install is required. The generated output is a single ES module loaded by NextFloor.
- Keep source, public documentation, config keys, mode values, diagnostics and tests in English. German UI translations and multilingual name-matching expressions belong in `src/localization.mjs`.
- Keep every real house plan, personal config, entity mapping, model asset, location, private identifier and screenshot out of the public repository. Use synthetic fixtures. Official authorship in the existing MIT license/package metadata is intentional.
- No direct mutation of saved plans, user packs, GLB bytes, Home Assistant entity states or native shared caches. Preserve interactive native objects and architectural hole/stair geometry.
- Do not disable functionality only because a host version is newer/unknown; check required hooks and writability, warn for known untested versions and restore native rendering on incompatibility. Add a version to the denylist only with reproduced evidence.
- Do not add polling or unconditional rebuilds on camera frames. Prefer event-driven work, bounded queues, batched updates and change detection. New features must preserve native responsiveness and fallback.
- Fix bugs with small reproducible tests. Avoid hard-coded assumptions about a particular house, object ID, room, model brand, or floor.
- Maintain a consistent release version in package metadata, registration, constants/symbols, bundle filename/header, build script, CI generated-output check, README and changelog when cutting a release. Config schemaVersion is independent of the plugin release version.

## Module map
| Module | Ownership |
| --- | --- |
| constants | Plugin identity, version symbols, canonical modes, persisted preference key |
| schemas | JSON schema definitions, runtime validation; source of generated editor schemas |
| configuration | Defaults, validation and one-time rule compilation |
| localization | UI labels, locale selection, language-specific recognition expressions |
| classification | Object-level precedence, pack indexes, fallback geometry and representation selection |
| scope | Selected floor/room, stacked floor behavior, deferred choices and parked vehicle handling |
| downloads | Shared source request queue, retry/backoff and scoped progress |
| compatibility | Host version discovery, required/optional hooks, per-viewer compatibility |
| viewer | Instance patching, geometry/mesh filtering, scheduling and rollback |
| ui | Dropdown, persistent display selection, progress overlay and component lifecycle hooks |
| install | Plugin API registration, optional config load, element discovery and diagnostic globals |

## Rendering contract
- Four cumulative modes: floorplan, furniture, details, full. In Full with lazy loading enabled, out-of-focus areas may keep simpler geometry. The host boolean `plain` is true for the first three modes; it is not a sufficient representation of the four-state mode.
- Classification defines *whether* an object belongs in a mode. Representation and scope decide *how* it appears. Keep these concerns separate, including in future adaptive or distance-based LOD.
- Structural stairs/hole objects and explicit structural rules take precedence. Then exact object ID, type, mesh, kind, rules, declared metadata and heuristics/defaults. Unknown auto-classified objects belong in Details by default. Match item names, not room-bearing object IDs or entire pack IDs.
- Prefer native representation, static pack fallback, custom replacement GLB or box-based fallback according to the existing `choose()` rules. Coordinate fallbacks are normalized to model dimensions, rotation, mirroring and mount height. If a safe explicit mount/fallback cannot be determined, retain native geometry rather than guessing the elevation.
- The temporary alias pack strips detailed meshes from eligible static pack items; register it only during the rebuild and restore the original pack list in a finally block. Do not apply it blindly to functional/interactive pack items.
- Filter both `withoutFurniture` (geometry) and `placeMeshes` (models). Preserve original floor references and parked state with finally blocks. Hiding a rendered mesh alone does not avoid its download or preserve geometry/holes correctly.

## Host integration and performance invariants
- Public registration uses `window.NextFloor` API version 1. The actual rendering hooks are private: required viewer methods are `withoutFurniture`, `placeMeshes`, `setPlain`, `rebuild`, `setPacks`. Optional hooks are listed in compatibility.mjs.
- Arm the `nf-view3d.start` hook before configuration finishes; connect on viewer assignment when possible, before initial setBuilding. A late patch can allow all original models to download on a cold start. Fall back to connecting after start if interception is unavailable.
- Main panel integration depends on `nextfloor-panel.updated`, the native plain button and preferences. Only replace native controls when a compatible viewer is active. Respect standalone/embedded views and multiple viewer instances; do not assume the main panel is always present.
- Scope is based on the requested floor and room, not animated camera state. Changes are coalesced, and hidden floors/parked vehicles must not bypass the detail filter.
- Wrap the existing mesh source; do not replace the host GLB parser or invalidate the global cache indiscriminately. Shared negative cache results make premature cancellation/failure dangerous. Retry transient null/rejected source requests inside the original promise; malformed GLB parsing is outside the wrapper.
- Defaults: four concurrent requests, 70 ms rebuild batch, one retry with 500 ms delay, 90 s delayed-model reporting threshold. Preserve synchronous rebuild behavior for native callers (especially setBuilding, which fits the rebuilt scene).
- A custom lower-detail mesh should keep fallback geometry until the replacement is placed. Restore method descriptors and native controls during rollback; stop timers and avoid late callbacks touching disposed viewers.
- Diagnostic APIs: `NextFloorLODStatus()`, `NextFloorLODDisable()`. The latter restores the current native viewer; permanent deactivation requires disabling the plugin and reloading.

## Build and verification
1. `npm run build`
2. `npm test`
3. `npm run benchmark`
4. Review generated bundle/schema diffs, and run the live smoke checklist in TESTING.md for viewer changes.

The synthetic benchmark is not an FPS or GPU benchmark. Never claim live compatibility or performance gains without a corresponding test. Review KNOWN_ISSUES.md before changing hooks or cache behavior, and ROADMAP.md before starting a larger feature.

## First task after handover
Review the existing source and tests, verify the checkout against the 1.0.0 baseline, then use the roadmap to agree on the next increment. Do not implement the entire roadmap in one change. Do not bump the release version solely for this documentation handover.
