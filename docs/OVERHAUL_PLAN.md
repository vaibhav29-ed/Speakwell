# Release gates
Track implementation separately from acceptance. No release gate passes solely on source changes.
- [ ] 1 Capture baseline, reproduce failures and verify reference behavior
- [ ] 2 Verify recording, inference on speech fixtures, validation and atomic writes
- [ ] 3 Review shell, document editor and responsive layouts
- [ ] 4 Verify organization and data transfer workflows against the reference
- [ ] 5 Verify smaller initial bundle, offline restart and upgrades
- [ ] 6 Run checks, visual review, accessibility audit and provider comparison
## Implemented and checked
- [x] Reproduce lost edit and capture baseline before app code changes
- [x] Repair capture, draft persistence, duplicate starts and guard failed inference
- [x] Verify memo editing, local project lifecycle and task persistence
- [x] Inspect visual output, measure initial chunks and check six widths
- [x] Test warm offline operations, persistence across restart, unit, integration, lint, types and production build

## Open verification and limitations
- [ ] Reach the Ramble site and source. Audit reference behavior and compare screenshots.
- [ ] Test clear English, Hindi, Hinglish, noisy and long speech against actual weights and a real WebGPU adapter. Verify model cache reload and correct transcript content.
- [ ] Verify physical microphone interruption, permission denial, seeking and mobile device codecs. Abrupt termination can lose in-memory chunks.
- [ ] Install and cold-start offline with a real service worker. Test update activation and browser eviction.
- [ ] Measure Lighthouse scores, screen-reader and keyboard behavior, animation frame timing, slow devices and large libraries. Native selects, confirmation dialogs and tooltips retain platform motion.
- [ ] Stress simultaneous edits across tabs. The text draft is shared within one origin and remains outside backups. Check local storage after quota errors.
