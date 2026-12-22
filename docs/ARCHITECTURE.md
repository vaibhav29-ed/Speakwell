# Speakwell architecture

Next.js App Router serves the public landing page and the optional catch-all notebook under /app. Native history changes select a view without replacing the application shell. The shell owns navigation and busy feedback. Zustand holds transient state. CSS owns motion and reduced-motion behavior. No server database, analytics, account or synchronization service is required.

## Device storage

Dexie is authoritative. UUIDs identify domain records. Memos store source, original and edited transcripts, timestamps, duration in seconds, project, mood, tags, topics and analysis. Recordings store Blobs with a unique memoId index. Extracted items reference source spans and retain manual flags and completion. Projects contain classification keywords. Settings persist preferences. v2 added task indexes and backfilled manual, hidden and due fields. v3 adds a single pending text draft for the local notebook. It does not replace any table.

Capture clears a matching text draft inside the memo insert transaction. Edits write independently of analysis. Explicit reanalysis commits edits and generated items atomically, retaining completed, manual and dismissed items. Summaries and extracted items reflect the last analysis until it is rerun. Project deletion clears memo assignments. Memo deletion removes dependent audio and items. Version 1 JSON import checks identifiers, references and audio sizes before transactional replacement. Full backups include audio. Unfinished drafts are outside the backup. Import disables previous live recognition consent. Storage is unencrypted and scoped to the origin and browser profile.

## Inference and organization

MediaRecorder selects a supported format and emits chunks. Stop saves available data before local inference. Abrupt process termination can lose unsaved chunks. The Web Audio decoder produces mono 16 kHz PCM. A job lock, transferable buffers, provider deadlines, quality gates and worker teardown protect persistence. See TRANSCRIPTION_DEBUG_REPORT.md. English rules and on-demand Compromise extraction run locally. The read layer scopes Dexie queries and groups items per memo. Fuse indexes Search only.

## Deployment

Run npm run build to bundle the installed browser runtime and worker, build Next and generate the Workbox manifest. Workbox caches the app shell, revisioned assets and runtime files, including encoded dynamic chunk paths. Transformers.js separately caches fetched weights. The browser must reach the public model host on first use. Updates wait for existing tabs to close. Keep the original HTTPS origin for existing data. Back up before moving origins or clearing site data. Browser cache eviction can remove assets.