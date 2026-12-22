# Verification log

## Workspace integration, December 22, 2026

- All 40 unit and integration tests passed, including the Dexie 4 upgrade, original audio preservation and shifting transcript anchors. Backup format 2 accepts version 1 imports. TypeScript, lint, the production build and encoded offline manifest checks passed.
- All 13 Playwright tests passed against the production server with disposable Chrome profiles. Coverage includes recording with a simulated microphone, pause, resume, discard, playback, upload and drop, editing and marking, backup restore, projects and task filters, calendar and digest navigation, system appearance, mobile navigation, and failed transcription recovery. Browser-provider live dictation was not exercised.
- The offline reload and a cold offline boot in a second Chrome process both opened a saved memo. Separately, the warm offline fixture check completed memo, task, digest and timeline operations without requests, then restored the task after restart.
- The layout review found no page errors or horizontal overflow at 360, 390, 768, 1024, 1440 and 1920 pixels. Transcript edits survived navigation.
- [Speech measurements](TRANSCRIPTION_DEBUG_REPORT.md) cover public English, Hindi and Hinglish samples. Structural validation does not establish recognition accuracy.

## Earlier workspace baseline

- npm test passed all 33 tests in seven files. Unit tests cover signal and text validation, duplicates, cancellation, timeout and provider simulation, live recognition indices, dates, extraction, search and digest. Integration tests use fake-indexeddb for migration, audio, recovery, edits, project removal, drafts, scoped queries and invalid imports. Two Vitest workers avoid contention when loading the NLP module.
- npm run check, npm run lint and npm run build passed. Workbox returned an empty warnings list and the encoded catch-all route check passed. Vitest reports a future config loader warning. The Playwright runner logged a NO_COLOR environment warning.
- Production Playwright passed six workflows. The regular localhost web server was unreachable in the sandbox. The IN_PROCESS configuration loads actual app HTML rendered by Next and actual compiled chunks through Playwright routes. This configuration skips one cold service worker test. The interactive UI, Dexie and browser APIs run inside Chromium. Recording uses Chromium's simulated microphone.
- The six passing workflows covered project classification, persistence, completion, fuzzy search and deletion, full backup restore and theme, audio recording through pause/resume and upload, mobile launch and draft recovery with back navigation and autosave, project edit/delete and date navigation, and corrupt audio retention with retry. The first test run caught a checkbox state reversal. The revised checkbox immediately reflects pending changes and rolls back failures.
- scripts/restart.cjs passed in an isolated persistent profile. After warming text analysis the browser went offline. Adding a memo, task completion, weekly digest and search passed without new network requests. A separate browser process restored the completed task, then reopened it. Both boots used the production HTML fixture. This does not verify offline installation.
- scripts/review.cjs captured 40 PNGs covering ten pages before and after at 1440 and 390. It checked document width at 360, 390, 768, 1024, 1440 and 1920. No uncaught page errors or document overflow in the final sweep. See [visual comparison](screens/after/capture-1440.png) and [performance](PERFORMANCE_REPORT.md).
- The Whisper probe verified decoding and invalid-input handling. Both models and both providers were blocked before generation. See [speech audit](TRANSCRIPTION_DEBUG_REPORT.md).

## Reproduction

Use Node 22.12+ and npm ci. Run npm test, npm run check, npm run lint, npm run build, npx playwright install chromium and npm run e2e. Keep port 3579 free. For restricted environments with Chromium installed, set CHROMIUM_PATH if needed and use the following PowerShell commands after building.

```powershell
node scripts/review.cjs fixture
$env:IN_PROCESS = '1'
npm run e2e -- --workers=1
node scripts/restart.cjs
node scripts/review.cjs after
Remove-Item Env:IN_PROCESS
```

Run node scripts/probe.mjs en=english.wav hi=hindi.wav hi=hinglish.wav with local files in a model-enabled environment. Check against known transcripts manually. The probe computes word error rates if a matching .wav.txt reference is present. See [the speech report](TRANSCRIPTION_DEBUG_REPORT.md) for fixture results.
## Speech follow-up
The current suite passed 39 tests across seven files. Six browser workflows passed in process and one cold offline test was skipped. TypeScript, lint and production build passed. See TRANSCRIPTION_DEBUG_REPORT.md for unresolved real-speech acceptance and provider evidence.
