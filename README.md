# NextFloor_LOD

Unofficial Level of Detail (LOD) extension for NextFloor, providing four cumulative display levels. The reference frontend is [NextFloor 0.39.6](https://github.com/therealMRBK/NextFloor/releases/tag/v0.39.6).

**1.4.0 release candidate.** Live Home Assistant acceptance is pending. The plugin depends on private viewer hooks that may change.


## Features

- Local configuration editor, device presets and per-object camera settings
- Optional anonymous debug overlay and temporary inspection of selected objects
- Four detail levels: Floorplan, Furniture, Details and Full (custom 3d models)
- Dropdown replacing the native floorplan toggle
- Automatic Level of Detail (LOD) management
- Reuse of native NextFloor simplified geometry
- Support for custom LOD geometry and GLB models
- Automatic object classification with configurable overrides
- Room- and floor-aware lazy loading of detailed models
- Configurable concurrent model downloads
- Automatic retry of failed downloads
- Loading progress indicator
- Optimized geometry updates through batching
- Optional external JSON configuration with JSON schema validation
- Runtime diagnostics and loading statistics
- Automatic compatibility checks and fallback to the native viewer
- English and German localization
- No modifications to existing floor plans or model files
- No additional dependencies

![alt text](images/LevelOfDetail.png "level of detail selection")
![alt text](images/LoadingScreen.png "loading indicator")
![alt text](images/Full.png "Full")
![alt text](images/Details.png "Details")
![alt text](images/Furniture.png "Furniture")
![alt text](images/FloorPlan.png "Floor")

## Installation

1. Copy `NextFloor_LOD_v1.4.0.js` to Home Assistant's `/config/www/` directory.
2. Disable older versions of the extension (if present) and enable `/local/NextFloor_LOD_v1.4.0.js` in NextFloor.
3. Hard-reload the page. Do not run multiple versions concurrently.

### Updating to 1.4.0

Keep a copy of your previous configuration. Keep both `NextFloor_LOD.config.json` and `NextFloor_LOD.geometry.json` in place. Valid schema version 1 files from 1.0.0 through 1.3.2 require no migration. Do not overwrite them with the examples or change `schemaVersion`. If rolling back, restore the previous configuration first because older versions reject new keys. Custom configurations must use the filenames and canonical mode values documented below. Existing house plans, packs and GLB assets can be retained if their optional mode metadata uses the canonical values. Select your preferred display level again if needed.

## Display levels

| Mode | Description |
| --- | --- |
| `floorplan` | Architecture, fixed kitchen and bathroom fixtures. |
| `furniture` | Also shows furniture using simplified geometry. |
| `details` | Also shows accessories, devices and vehicles using simplified geometry. |
| `full` | Original models within the current focus; outside it, lazy loading may retain simplified geometry. |

The UI follows Home Assistant's language, or the browser language when HA does not expose one. German and English translations are provided, with English as the fallback. Set `language` explicitly to `de` or `en` to override automatic language selection.

Native NextFloor geometry and existing pack fallback parts are reused when available. Imported objects without suitable fallback geometry use basic boxes. Classification uses native types, pack metadata and common object or mesh names. It is heuristic, not semantic GLB analysis. Unknown objects default to Details and may need explicit overrides.

## Local configuration editor

From the repository root or extracted release directory, run `python3 -m http.server 8000 --bind 127.0.0.1` and open [the editor](http://127.0.0.1:8000/editor.html). Stop the server with Ctrl+C when finished. The editor runs separately from Home Assistant and processes files in the browser.

Import your existing configuration before editing to retain its settings, or start with a blank configuration. Choose an object ID, type, mesh or kind and its minimum display mode. Use the list to change or remove assignments. Export JSON and follow the configuration instructions below. Reloading the tab loses unsaved changes.

Use **Add fallback** or **Add replacement** to create a rule. All supplied conditions must match. Blank conditions match every eligible item. Use **Up** and **Down** to put specific rules before broad ones. The first match in each list wins.

- Box fallbacks use named geometry or colors. Geometry keyed directly by kind takes priority. The runtime evaluates box rules without a floor, so clear the floor field on inactive imported fallbacks to enable them across floors.
- Replacements require a mesh ID. Leave color blank to inherit the original color, enter a hex color such as `#336699`, or enter `null` to clear it.
- Load your geometry JSON to suggest names and block export on unresolved references. A failed import blocks export until you load a valid file or choose **Clear**. Without a geometry file the editor checks the configuration alone. Geometry is kept separate and never included in the export.

## Device presets

Open **Device presets** in the local editor, choose **Add preset**, and change only the settings you want to override. Assign the saved preset to Desktop, Tablet or Phone, then export the configuration. Multiple devices can share a preset. Unassign a preset before removing it. Use the 1.4.0 bundle because older releases reject the new keys.

```json
{
  "schemaVersion": 1,
  "adaptive": { "enabled": true },
  "presets": {
    "compact": {
      "adaptive": { "profile": "mobile", "detailPixels": 144 },
      "performance": { "maxConcurrentDownloads": 2 }
    },
    "balanced": {
      "adaptive": { "detailPixels": 112 },
      "lazyLoading": { "rooms": true }
    }
  },
  "devicePresets": { "phone": "compact", "tablet": "balanced" }
}
```

The plugin selects one preset at startup for all viewers on the page. A coarse primary pointer with a shorter screen edge below 600 CSS pixels selects Phone. Other coarse-pointer screens select Tablet. Other pointers select Desktop. This heuristic can misclassify hybrid devices. Missing device information or an unmapped class leaves the base settings in effect. Rotation and resizing do not change the selection.

Presets override individual fields under `adaptive` (except `objects`), `performance` and `lazyLoading`. Omitted fields inherit the base configuration, then plugin defaults. Per-object camera settings still apply. The four display modes, their saved preference and object assignments remain independent. The existing `adaptive.profile` selects a frame budget only.

For a browser-specific override, run `NextFloorLODPreset("compact")` in the Home Assistant browser console and reload. Use `NextFloorLODPreset(null)` and reload to return to automatic selection. The override requires local storage and applies to this browser on this origin. An unavailable stored name is ignored. Inspect `NextFloorLODStatus()[0].preset` for the active name and selection source, or `null` for base settings. The redacted export omits preset names.

## Optional configuration

The JavaScript file is sufficient for a new installation. Copy the example JSON files, remove `.example` from their filenames, and put them in `/config/www/` only if you need custom rules:

- `NextFloor_LOD.config.json`
- `NextFloor_LOD.geometry.json` (only needed for custom box geometries).

Example configuration:

```json
{
  "schemaVersion": 1,
  "classification": "auto",
  "language": "auto",
  "objectLevels": { "desk_1": "furniture" },
  "typeLevels": { "lamp_floor": "details" },
  "meshLevels": { "my_camera": "full" },
  "performance": {
    "maxConcurrentDownloads": 4,
    "rebuildBatchMs": 70,
    "downloadRetries": 1,
    "retryDelayMs": 500
  }
}
```

- `classification: "auto"`: automatic rules for objects without an explicit assignment.
- `classification: "explicit"`: use explicit assignments and configured rules; unassigned objects default to Details.
- Assignment priority: exact object ID > type > mesh > kind > explicit rules > item metadata > automatic classification or explicit default. Actual staircases, items that create holes, and explicit structural rules take precedence.
- Canonical mode values: `floorplan`, `furniture`, `details`, `full`. Use these values in configuration and optional object/pack metadata.
- Additional configuration fields: `kindByType`, `kindByMesh`, `kindLevels`, `structuralRules`, `levelRules`, `fallbackRules`, `meshReplacements`, `defaultFurnitureRule`, `defaultColor`, `lazyLoading` and `performance`.
- Custom geometry parts are normalized boxes: `[x,z,w,d,y,h,"#rrggbb"]`. The x/z offsets are relative to the object's center, y to its base, and w/d/h to the object's dimensions. For example:

```json
{
  "schemaVersion": 1,
  "geometries": {
    "custom_table": [[0, 0, 1, 1, 0.92, 0.08, "#79552f"]]
  }
}
```

A matching config rule must reference the geometry. The JSON schemas in `schemas/` support VS Code and other compatible editors. Strict validation rejects unknown fields and invalid values. Invalid configuration leaves the native view active rather than silently overriding settings.

## Camera-aware detail

This experimental option applies only to Full. Add the following to your configuration, keeping your other keys, and reload the viewer.

```json
{
  "schemaVersion": 1,
  "adaptive": {
    "enabled": true,
    "detailPixels": 96,
    "hysteresisPercent": 20,
    "dwellMs": 600,
    "detailHoldMs": 3000,
    "idleMs": 600,
    "intervalMs": 200,
    "prefetchCm": 0
  }
}
```

The plugin projects each eligible static model's rotated bounds into CSS pixels. Small or off-screen models use existing pack or box fallbacks. With these settings, a simplified model needs about 115 pixels to regain detail. A detailed model keeps it down to about 77 pixels. Changes normally wait at least 600 ms between switches per model. During motion the current detail is retained. Camera updates wait for 600 ms of stillness after the last change in position, projection or viewport size. The minimum sample interval still applies. Set `idleMs` to 0 for the previous interval-only behavior. Native scene changes and download completions may still trigger rebuilds. A sample requests a rebuild only when representation decisions change.

When a camera sample first requests less detail, the model keeps its detailed representation for another three seconds. With the default 600 ms idle delay, simplification normally happens about 3.6 seconds after motion stops. Zooming back in before the next downgrade cancels it. This hold never delays a return to detail. Set `adaptive.detailHoldMs` to 5000 for five seconds or 0 for the previous behavior. The hold overlaps the minimum dwell time and resets on floor, room or mode changes.

The first synchronous build can use temporary fallbacks until the camera fits the scene. Structural items, recognized interactive models, selected furniture, explicitly assigned models and items without safe dimensions or mount height bypass camera simplification. Furnishing mode suspends camera adaptation. Existing floor and room restrictions still apply. Set `prefetchCm` above zero to allow projected, sufficiently large static models just beyond the focused room boundary on the same floor. The distance uses model centres. Hidden floors remain excluded.

Check `NextFloorLODStatus()[0].adaptive` for camera availability, candidates, samples and camera-triggered rebuilds. The feature relies on the private render method, viewport size and camera matrices. Missing capabilities leave ordinary Full behavior in place. Remove the adaptive block or set `enabled` to false to restore the default.

### Per-object camera settings

Use **Camera detail by object** in the local editor or add an `objects` map under `adaptive`. Install the 1.4.0 bundle before using this key. Older builds reject unknown settings.

```json
{
  "schemaVersion": 1,
  "adaptive": {
    "enabled": true,
    "objects": {
      "demo_table": { "detailPixels": 48, "detailHoldMs": 5000 },
      "demo_chair": { "detailHoldMs": 0 },
      "demo_clock": { "enabled": false }
    }
  }
}
```

Keys match exact object IDs across floors. Omitted fields inherit the global settings. The table keeps detail at smaller projected sizes and waits five seconds before simplifying. The chair skips the extra hold. The clock follows normal floor and room scope without camera simplification or camera prefetch.

Use 8–4096 CSS pixels and 0–60000 ms. Performance profiles scale the individual threshold too. Hysteresis, minimum dwell, eligibility checks and the global switch still apply. An explicit level assignment already exempts an item from camera adaptation.

### Optional performance profiles

To let the plugin adapt to sustained rendering load, add `"profile": "auto"` inside the `adaptive` block and keep `enabled` true. Existing configurations retain fixed thresholds and concurrency by default.

| Profile | Frame budget | Behavior |
| --- | --- | --- |
| `off` | None | Keep the configured camera threshold and download limit |
| `desktop` | 17 ms | Aim for more frequent frames |
| `mobile` | 33 ms | Allow more work per frame before simplifying |
| `auto` | 17 or 33 ms | Select mobile for a coarse primary pointer and desktop otherwise |

Set `targetFrameMs` to a positive integer up to 100 to override an active profile's budget. Zero uses its default. The budget guides detail decisions and does not set an FPS limit. For example, use this configuration to try automatic selection with the existing settling delay.

```json
{
  "schemaVersion": 1,
  "adaptive": {
    "enabled": true,
    "profile": "auto",
    "idleMs": 600
  }
}
```

Each viewer measures intervals between moving frames and time spent in the host render call. It checks the last 24 samples every 12 samples. Two consecutive overloaded windows raise the threshold by 35% of the configured base and lower the viewer's download limit by one. Four light windows reverse one step. Each window needs 18 qualifying samples. Changes are separated by at least four seconds, with up to three steps and at least one download slot. Running transfers finish normally. Camera detail decisions still wait for the configured idle delay.

Inspect `NextFloorLODStatus()[0].adaptive.policy` for the resolved profile, median frame interval and render duration, current step, threshold and download limit. Measurements start after 24 valid intervals. The step resets when leaving Full. Display preferences and native shadows, lighting and resolution remain unchanged.

## Compatibility and recovery

The plugin uses NextFloor's private viewer hooks. Version 0.39.6 is the current reference. The diagnostic flag `verifiedVersion` identifies reviewed versions 0.39.0 and 0.39.6. It does not certify live HA acceptance. Other versions are enabled automatically if the required hooks exist and can be patched. Diagnostics mark untested versions as unverified without logging a console warning. If the version is unavailable, the same capability checks apply. Only confirmed incompatible versions or failed capability checks prevent activation. Passing the checks does not guarantee compatibility.

Recoverable patch errors restore the native viewer methods and controls. Source requests that reject or return null are retried once by default after 500 ms, before NextFloor caches the result. Malformed GLBs are not retried. Reload after exhausted failures, because NextFloor caches negative results.

### Temporary inspection

Enable **Show the selected item in full detail within the focused area** in the local editor or set `"inspectSelected": true` at the top level. Use the 1.4.0 bundle. The option is off by default.

In Floor plan, Furniture and Details, selecting a single item in NextFloor temporarily requests its original representation. This can reveal an item normally hidden by the mode or bypass a replacement model. Selection changes, clearing the selection or moving the item out of focus restore the normal rules. Floor and room restrictions still apply. Full retains its existing adaptive selection behavior.

The viewer must expose a unique furniture ID in `selectedFurniture`, a writable `render` method and `invalidate`. This option follows the host selection. It adds no picking controls for hidden items. Duplicate or unknown IDs are ignored. Original meshes may need to download and can stay in the host cache. Neither the plan nor the saved mode changes.

Check `NextFloorLODStatus()[0].inspection` for the configured switch, render hook availability and active override. The debug overlay labels the temporary original as “Selection”.

### Anonymous debug overlay

Enable **Show anonymous LOD decisions in the viewer** in the local editor or add `"debugOverlay": true` at the top level of the configuration. Use the 1.4.0 bundle. Reload the viewer after saving. Remove the key or set it to false to turn the overlay off.

The top-left summary groups the latest mesh placement decisions by representation and primary reason. For example, `Boxes 5 · Camera 3, Floor/room 2` means camera adaptation simplified three items and focus restrictions simplified two. Hidden floors count as hidden. Pending replacements count under their temporary fallback until placement. “No safe fallback” means the original model was retained in a simplified mode.

Counts include parked vehicles processed by the placement pass. They describe plugin decisions, not actual pixels, download completion or GPU residency. The overlay contains no names, IDs or asset paths. It does not redact the scene behind it. It requires a viewer stage and works independently of loading progress.

### Diagnostics

Run `NextFloorLODStatus()` in the browser console to inspect compatibility, current mode, model loading, retry statistics, rebuild statistics and per-floor classification counts. Keys and mode values are in English.

For sharing, use `JSON.stringify(NextFloorLODExport(), null, 2)`. The export omits floor, room, object and mesh identifiers, raw errors and URLs. Review the aggregate counts before sharing. The full status includes identifiers.

- Queued source requests use the highest priority assigned by any active viewer. The selected floor or room comes first, followed by other visible floors, simplified areas with required models and finally stale work. Ties retain queue order. Running transfers finish normally.
- `representations` records scoped decisions including parked vehicles. `replacementFallbacks` counts replacements still awaiting first placement. Hidden floors may retain geometry. `progress.ready` counts unique placed mesh IDs.
- Shared `downloads` counts source attempts, null results, rejections, terminal failures, successful transfers and stale work. `trackedSources` counts distinct source keys observed during this session. Cache hits and parser outcomes inside NextFloor are unavailable. Renderer resource counts appear when exposed by the host.

Run `NextFloorLODDisable()` to restore the native view and controls for current viewers. To disable the extension permanently, deactivate it in NextFloor and reload the page.

## Development

Node.js 22+; no npm dependencies.

- `npm run build`: generates the single installable JS and both editor schemas from the ES modules in `src/`. Edit the source files, not the generated output.
- `npm test`: portable test suites covering configuration/schema, classification, controls, startup, localization, retries and native fallback. GitHub Actions workflow included.
- `npm run benchmark`: synthetic 1,000-object CPU classification, box generation and a 64-model replay with simulated frame timings; it does not measure FPS, GPU, GLB load time or actual render cost.

See [the browser benchmark](benchmarks/README.md) for repeatable desktop and mobile floor switches.

Source code, documentation, diagnostics and configuration use English. Translations and multilingual model-name matching are maintained in the localization module.

## Limitations and release status

- Development builds were tested internally against NextFloor's compiled geometry and GLB loader with mock DOM controls. A live Home Assistant/browser smoke test is still required.
- NextFloor private viewer hooks and panel controls are version-dependent; support for other NextFloor versions is not guaranteed.
- The package contains no private house plans, furniture packs or GLBs.
- Before a public GitHub release: complete a live smoke test and check distribution/compatibility with the NextFloor maintainer.


## License

[MIT](LICENSE) — Copyright (c) 2026 Philippe Wechsler.

NextFloor_LOD is an independent extension for [NextFloor](https://github.com/therealMRBK/NextFloor), which is also licensed under the MIT License. NextFloor is a separate project and is not bundled with this extension. The license here applies to the plugin code and documentation, not to users' 3D models, house plans or other third-party assets.
