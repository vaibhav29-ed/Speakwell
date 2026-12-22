# Speakwell

Speak freely. Stay organized.

A Next.js App Router notebook for one browser profile. No login, database server, hosted transcription key, analytics or sync. Local data is unencrypted and scoped to the exact origin, including port. Keep full backups outside the browser.

## Run locally

Use Node 22.12+ or Node 24 with npm and network access to npm during setup.

```sh
npm install
npm run dev
```

Open http://localhost:3000 and choose **Open app**. For a first test, create a project with the keyword "dashboard". Paste the following into Capture.

> I need to finish the dashboard tomorrow. What if we add offline support? We decided to use IndexedDB. Should we add authentication?

Check the project and four extracted items. Complete the task and reload To-dos. Use Settings to select an audio mode, predownload a model or export a backup.

## Verification and production

```sh
npm run check
npm run lint
npm test
npm run build
npx playwright install chromium
npm run e2e
npm start
```

The browser suite starts its own production server on port 3579. Workbox runs only in production. Use localhost or HTTPS. Open /app online, wait for service worker activation, download a Whisper model in Settings and test a recording before disconnecting. Install from your browser's app menu when supported. Close all tabs to activate a waiting update. Keep the generated lockfile after a successful install.

For Vercel import this directory as a Next.js project with the npm build command above. The worker, local ONNX runtime assets and icons are generated before Next builds. Workbox generates public/sw.js afterwards. Verify /sw.js returns JavaScript, /app/memos/example opens the notebook, and cached app routes reload offline on the target origin. No environment variables are required. Deploying a new origin does not transfer notes. No deployment was performed in this workspace.

## Data and privacy

- Local Whisper downloads public model files from Hugging Face. Audio is decoded locally. Large files and offline models need sufficient RAM and browser storage. Upload limit is 100 MB. Browser codec support varies.
- Live speech is opt-in and can send audio to provider servers. File uploads in live mode use Whisper. Audio-only mode skips automatic transcription. Imported settings disable live speech until consent is given again.
- JSON schema version 1 stores metadata. Full backup adds Base64 audio only during transfer. Import replaces the whole notebook after confirmation. Markdown is for reading, not restoration. Check the recording count before replacing data.
- Use one editing tab at a time. Abrupt tab closure can lose chunks before Stop. Normal stop and microphone interruption save available chunks when the recorder delivers them. Cache eviction or clearing site data can remove models or notes.

## Implementation and limits

See [verification](docs/TEST_REPORT.md), [open checks](docs/OVERHAUL_PLAN.md), [architecture](docs/ARCHITECTURE.md), [audit](docs/AUDIT_REPORT.md) and [dependencies](package.json). The project uses a small local shadcn-style Radix/CVA button and Tailwind. Extraction is rule-based English. Relative dates cover today, tonight, tomorrow, the day after tomorrow and numeric day offsets. Summaries use the first two sentences. Corrections to source wording can produce an additional item alongside an earlier manually edited one. Weekly completion covers tasks sourced from the selected week's memos. Project controls support creation, viewing and memo assignment. Project removal keeps memos and clears their assignment. Search reads memo metadata and items into memory, excluding audio. The digest scopes reads to the selected week. Very large notebooks or backups may exceed memory.

The Ramble URL was inaccessible during development. Screens and interactions follow the supplied brief. See [speech diagnostics](docs/TRANSCRIPTION.md) for the model configuration, provider comparison and remaining verification limits.
Text drafts and editor changes save locally. Use Save & analyze again to refresh extracted items after changing the transcript. Save pending drafts as memos before exporting or importing.
