# Performance measurements

The same scripts/review.cjs scenario ran against production Next output in a fresh Chromium context at 1440 × 950. Playwright served Next-generated HTML and static files directly from the build. There was no external network or microphone permission time in this measurement. Values come from [baseline](screens/before/metrics.json) and [final](screens/after/metrics.json).

Measure | Before | After
---|---:|---:
Unique initial JavaScript requested, raw file bytes | 1,199,235 | 745,217
Elapsed navigation time when the first heading was visible, ms | 689 | 439
Uncaught page errors in the visual sweep | 0 | 0
Page and width combinations with horizontal document overflow | 0 of 60 | 0 of 60
Edit survived immediate navigation | No | Yes

The 454,018 byte reduction is 37.9%. The heading time is one sample per build. It includes browser automation overhead and should not be used to predict network loading or real-device latency. Zero horizontal overflow does not prove all controls are visible. The earlier mobile navigation covered form content despite passing that measurement.

## Changes and tradeoffs

- The application shell uses CSS transitions and imports the Compromise analysis module on demand. Blank audio capture avoids loading the analyzer before audio is persisted. The first text analysis pays the module initialization cost. No Whisper session is created on the landing page or by navigating stored memos.
- Dexie limits recent notes to three, scopes details and project queries, selects the requested week by index and filters tasks by type. Derived maps replace repeated item and project searches. Calendar membership is computed once per filter set. Only Search builds a Fuse index. Results are debounced.
- Timeline renders 40 memos per page with content visibility hints. The full Timeline, Search and Calendar still read metadata and extracted items into memory. Text analysis remains on the main thread. Long recordings still require whole-file decoding. Benchmark large real libraries separately.
- The mono array is transferred directly to WASM. GPU attempts keep a PCM copy for fallback. Each provider attempt uses its own worker to allow forced termination. Model weights use browser caching. Session reuse has not been measured or introduced.
- Lighthouse was unavailable. Frame rate, peak memory, formal accessibility scores, field CLS and model speed were not measured. No target scores are claimed.