This historical checklist describes the initial build. See [current verification](TEST_REPORT.md) and [remaining work](OVERHAUL_PLAN.md) for the overhaul.

# Delivery status

Source exists for each phase. A release checkbox requires passing automated checks and a browser review. All release checks remain open.

- [ ] 1 Verify Next shell, deep links, desktop collapse, mobile navigation, theme and Dexie upgrade.
- [ ] 2 Verify capture, microphone denial and interruption, replay, editing, deletion and quota handling.
- [ ] 3 Verify live speech consent, cancellation, model download, WebGPU, WASM and offline retry.
- [ ] 4 Run extraction, classification and reanalysis suites against installed versions.
- [ ] 5 Verify all date and project filters, fuzzy matches, completion persistence and digest boundaries.
- [ ] 6 Test install, offline refresh, updates, backup restoration and invalid imports.
- [ ] 7 Review landing and notebook on phone and desktop, run strict checks, build and test deployment.

## Local evidence

The directory was initially empty. Web and direct HTTP access to Ramble failed. Registry installation returned EACCES and the cache lacked required runtime dependencies. The per-phase npm test, typecheck and ESLint commands could not launch their binaries. Playwright could not launch either. Production build stopped at the missing esbuild import after correcting a script syntax issue. Dependency resolution, full strict types, UI rendering and acceptance remain unverified.

Cached TypeScript 5.9.3 parsed the source. A temporary Node harness exercised the real pure extraction, classification, digest and Zod schema functions. Seven assertions passed using cached date-fns 3.6.0 and Zod 4.4.3. This is partial evidence only. The manifest specifies date-fns 4.x. Vitest and Playwright cases live under tests. The temporary compiler and cache are not project dependencies.