# 13. Codex implementation plan and handoff

## 13.1 Delivery rule

BUILD-001: Codex must implement a working application from this specification, maintain a visible requirement register and provide verifiable evidence. It must not treat static mockups, in-memory forms or a page that loses data on refresh as a finished CMS. The full scope includes all 28 module families, not only the first 20.

The package is model-independent. Selecting a particular Codex model is a user/platform choice; these files do not switch the model or prove which model is running. The current documentation was prepared in this ChatGPT session. No repository, production environment or live integration is claimed to have been created by this handoff.

Read CODEX_START_HERE.md, the decision baseline and the requirements CSV first. Then inspect the actual repository, applicable AGENTS.md instructions and available environment. Use existing working architecture where compatible; record a reasoned decision before replacing it. If no repository exists, create a clean project structure under the authorized workspace. Dependency versions must be checked against official documentation and locked when implementation begins.

## 13.2 Work breakdown and exit evidence

| Milestone | Deliverable | Exit evidence |
|---|---|---|
| B00 Foundation | Repository, development setup, architectural decisions, CI, environment examples, requirement tracker | App boots; locked dependencies; PostgreSQL connection; owner bootstrap; CI proof; no production secrets |
| B01 Access and brands | Staff login, roles, workspace/brand scoping, settings, destinations, audit | Direct-API permission tests and cross-brand isolation; role matrix matches UI |
| B02 Media and themes | Upload/process/library/crop/focal point, EN/AM fonts, token inheritance | Valid/invalid upload evidence; versioned variants; scope/deletion tests; preview with both languages |
| B03 Editor foundation | Page management, module tree, structural layout, autosave, undo/redo, preview, schema validation | Persistent round trip; conflict recovery; keyboard reorder; width and locale previews |
| B04 Core modules A | M01-M10, their variants and edit controls | Per-type fixtures and tests; responsive rendering; real saved content; no inert controls |
| B05 Core modules B | M11-M20, tabs/collections/media/legal behavior | Remaining core fixtures; accessibility; locale and media behavior; module registry completeness |
| B06 Shared content | Reusable modules, footer editor, footer selection, templates and dependency impact | Follower/copy/pin behavior; each footer mode; used-on lists; cycle/depth limits |
| B07 Publication | Immutable revisions, atomic brand manifest, schedule/unpublish/rollback, preview privacy | Concurrent publication, stale input, partial failure, retry and rollback evidence |
| B08 Delivery and embedding | Public page/module URLs, loader, iframe fallback, SPA lifecycle, adapters and diagnostics | Controlled host integration tests; exact-origin messaging; multiple instances; mobile host verification |
| B09 Advanced data | M21-M26, connector contracts, freshness, server form handling and moderation/access | Real or clearly blocked integrations; malformed/stale-data tests; form/privacy/rate-limit evidence |
| B10 Advanced presentation | M27-M28, popup/overlay and sticky behaviors | Focus/scroll/host-boundary tests; safe fallback where no host adapter exists |
| B11 Operations and acceptance | Monitoring, backups, restore, deployment package, documentation and handoff | Full requirement report; restore drill; staging acceptance; known blockers; approved production plan |

These are logical work packages, not a promised delivery calendar. Some can run in parallel after their dependencies exist. B02 and parts of B03 can proceed together; module teams can work from a stable registry contract; publication and embed tests can begin with a small fixture set. Integration-dependent modules must remain explicitly marked blocked until the external contract is available.

## 13.3 Architecture ownership and parallel work

Assign one owner to the common schema, one to the public renderer and one to publication semantics. Teams may build module families independently only after the common envelope and design tokens are fixed. Shared API changes require contract updates and fixture validation in the same change. Keep editor-only dependencies out of the public bundle.

A useful repository arrangement is backend application code, editor source, public renderer source, module definitions, shared contracts, browser test fixtures, documentation and deployment scripts. The exact folder names may follow the chosen framework. There must be a clear boundary between draft editing and published rendering, and between source references and production assets.

Use focused branches or isolated worktrees for parallel implementation. Preserve unrelated user changes. Integrate through reviewable commits and meaningful tests. If a migration changes public content shape, include compatibility handling and a deterministic migration or explicit re-publication strategy.

## 13.4 Testable vertical slices

The first useful slice is one authenticated brand, one uploaded image, one hero module, one standard footer, a persisted draft, one publication and one embedded public page. That slice exercises storage, authorization, rendering and delivery together. It is a foundation demonstration, not acceptance of the complete product.

The second slice adds a promotion carousel, bilingual help guide, editor conflict handling and a footer update across two pages. The third adds a shared module, a failed publication build and a single-page rollback. These slices expose the central risks before the full catalogue is filled out.

Module completion then proceeds against the same common controls: content, appearance, responsive layout, actions, accessibility, visibility and data source where relevant. Each module must use the actual media library and destination registry. Avoid parallel one-off settings systems that cannot participate in versioning or localization.

## 13.5 Continuing across Codex sessions

BUILD-002: Maintain IMPLEMENTATION_STATUS.md with the current commit, completed milestones, requirement status, exact tests run, failures, blocked external inputs and the next concrete action. Include migrations/configuration changes and any live-environment action already authorized or performed. Do not include secrets or full personal data.

Before a session ends, commit or otherwise preserve authorized work and record the exact branch/worktree. A new session reads that handoff, inspects the current files and resumes the earliest incomplete dependency. It must not restart the project, overwrite working modules or repeat an unverified claim of completion. Failed tests remain failed until rerun successfully on the relevant version.

The milestone prompts in codex/MILESTONE_PROMPTS.md are task boundaries, not separate contradictory specifications. The baseline, contracts and requirement register remain authoritative. If two documents conflict, record the conflict, propose a consistent decision and update all affected files rather than silently choosing whichever is easier.

## 13.6 Completion report

BUILD-003: The final implementation report must state what works, where it is deployed if deployment was authorized, how to access the back office, how to create/publish/embed a page, how to edit and attach a footer, and how to recover from a bad publication. Include the release commit, validation evidence, module coverage, outstanding issues and operating ownership.

Do not claim live payment/game/account integrations when the implementation only renders buttons. Do not describe blocked or demo-only advanced modules as operational. The user must be able to distinguish completed CMS features, tested host adapters and external services still awaiting configuration.
