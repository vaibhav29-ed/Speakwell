Keep Speakwell local-first. Never send content to a service without explicit consent. Preserve original media and text. Version Dexie and backup changes. Keep inference off the UI thread. Run npm test, npm run check, npm run lint and npm run build before release. Test offline with a production build.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Regression workflow
Use disposable browser profiles for QA. Never clear personal IndexedDB for diagnosis. Run type checks separately from builds. Keep dynamic paths encoded in the offline manifest. Run the browser checks in docs/TEST_REPORT.md. Distinguish speech fixture accuracy from validation tests and warm offline use from a service worker cold start.
