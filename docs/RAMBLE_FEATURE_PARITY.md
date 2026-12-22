# Reference audit
The live site timed out, GitHub denied access and web search returned no usable application evidence. No Ramble screenshot, observed behavior, visual comparison or license reuse is claimed. Priorities follow the supplied requirements. Local verification is separate from parity.

Feature | Ramble behavior | Speakwell before | Required change | Speakwell after | Test evidence | Status
---|---|---|---|---|---|---
Capture and recording | Unverified | Timer updated on animation frames. Permission wait could trap navigation | P0 Guard sessions, cancel permission wait and correct timing | Session guard, monotonic timing, permission cancellation | Chromium simulated mic, replay element and upload | Partial, physical device open
Transcription | Unverified | Q8 WASM and optional GPU with validation. No real weights here | P0 Audit generation, signal and mixed script checks | Window and token counts, bounded output and stronger validation | Signal probe and unit doubles | Blocked on actual weights and GPU
Memo editing | Unverified | Immediate navigation loses edits | P0 Autosave and protect retry | Local draft, autosave and explicit analysis | Mobile history and editRetained | Locally verified
Persistence | Unverified | Transactional delete, separate edit and analysis operations | P0 Atomic edits and deletion tests | Dexie v3 additive migration and atomic edits | Integration migration, restore and Chromium restart | Locally verified
Navigation | Unverified | Scrolling mobile strip hides destinations | P1 Accessible compact mobile navigation and active detail routes | Native mobile dialog and active parent route | Mobile Playwright and visual sweep | Local smoke passed
Timeline | Unverified | Every row rendered and all search fields built | P1 Limit lists and avoid search indexing | 40-row pages and scoped recent view | Timeline navigation, screenshots and limit test | Local smoke passed
Calendar | Unverified | Month changes leave previous selection | P1 Synchronize selection and activity | First day selected on month switch and accessible activity labels | Month switch test | Local smoke passed
Projects | Unverified | Create only | P1 Edit and transactional unassignment on removal | Update, delete and preserve assigned memos | UI project lifecycle and Dexie assignment tests | Locally verified
Tasks | Unverified | Native prompt and quadratic source lookup | P1 Inline editing and indexed source mapping | Inline edit and immediate checkbox feedback with rollback | Completion, reload and restart reopen | Local smoke passed
Search | Unverified | Indexes rebuilt on unrelated renders | P1 Isolate search and match previews | Memoized Fuse index and clearer empty state | Fuzzy unit test and offline query | Locally verified
Digest | Unverified | Repeated membership scans | P1 Scoped weekly reads | Indexed week range with empty week feedback | Browser week switch and offline counts | Local smoke passed
Settings and transfer | Unverified | Schema validation and replace on import | P1 Reject duplicates and test round trip | Duplicate validation before replacement and export feedback | Browser theme and backup round trip | Local smoke passed
Offline | Unverified | Full precache including runtime | P1 Check update handling and precache | Encoded chunk paths and guarded update registration | Cache build and network-disabled warm app | Cold boot open
Appearance and motion | Unverified | Geist, generic form styles, route opacity | P2 Document typography, motion and keyboard states | Tokenized notebook, responsive drawer and reduced motion | Desktop and mobile PNGs, six widths | Manual accessibility testing open
Landing page | Unverified | Branded marketing and product preview | P2 Keep notebook loading on demand | Prefetch disabled | Mobile CTA test | Local smoke passed
