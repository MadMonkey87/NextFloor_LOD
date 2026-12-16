# Synthetic browser loading benchmark

Run `npm run build`, then `node benchmarks/serve.mjs` and open http://127.0.0.1:8110/ in a foreground tab. For comparison, run `node benchmarks/serve.mjs --baseline` and open http://127.0.0.1:8100/. The baseline requires Git history containing 35745b5. Each server exposes only the page, scene module and chosen plugin bundle. Missing optional JSON files return 404 by design.

For a phone or tablet on a trusted network, append `--lan` to each command and replace 127.0.0.1 with the computer's LAN address. Stop the servers after testing. Record device, browser, power mode and refresh rate. Alternate versions for at least five reloads per device and compare medians. Keep the tab visible.

The scene uses a mock viewer, the actual plugin wrappers and a canvas. Two floors have 24 distinct models each. Each simulated source call waits 40 ms and returns 4096 bytes. The viewer caches pending work and completed buffers. The upper floor is selected immediately after the first synchronous build. In "all" both floors remain visible. In "single" the lower floor becomes hidden. Each scenario starts with an empty model cache and repeats with a new viewer sharing the populated cache.

- First usable time starts at the switch and ends on the first animation frame drawing all 24 upper-floor models. Frame p95 measures animation callback intervals through queue drain with at least 11 intervals.
- Request totals count source calls. Queue and active counts are sampled immediately after the switch. Stale queued work is derived from the fixture's pending and active sets for comparability with 1.0.0.
- Retained bytes count only buffers in the fixture cache after viewer disposal. The host owns its renderer, parsed models and shared cache. No safe eviction or cancellation contract has been established. The plugin leaves shared assets intact.
- This fixture excludes real network traffic, GLB parsing, WebGL and HA. It cannot establish GPU usage or live viewer speed.

## Desktop sample

One Firefox 162 headless run on Linux during 1.1 development. Timing varies between runs. Physical mobile and live HA results remain outstanding.

| Stack | Cache | First usable ms 1.0 / 1.1 | Frame p95 ms 1.0 / 1.1 | Requests | Queued / active / stale queued | Rebuilds |
| --- | --- | --- | --- | --- | --- | --- |
| all | cold | 523 / 370 | 39 / 39 | 48 | 44 / 4 / 0 | 8 |
| all | warm | 11 / 20 | 23 / 25 | 0 | 0 / 0 / 0 | 2 |
| single | cold | 428 / 377 | 66 / 29 | 48 | 44 / 4 / 20 | 8 |
| single | warm | 18 / 16 | 35 / 27 | 0 | 0 / 0 / 0 | 2 |

Counts matched across versions. Both retained 196608 fixture bytes after each pass. The all-visible case exercises the new distinction between selected and other visible floors. Both versions already prefer wanted work over stale work in the single-floor case.
