# Modular CMS decision baseline

Document version: 1.0. Date: 21 December 2026. Timezone for user-facing schedules: Africa/Addis_Ababa. Status: implementation specification, not a claim that the product or integrations already exist. Working product name: Modular CMS.

## Purpose and scope

Build an independent hosted visual CMS with its own authenticated back office, multiple brands, pages, reusable modules, media uploads, editable theme/style settings, a separate standard-footer editor, stable page/module embed links, standalone pages, publication/versioning, and responsive rendering. The Zplay saved homepage is a visual reference. No betting engine, wallet, deposits, withdrawals, identity service or live jackpot is supplied by the CMS. Such buttons use configured destinations or an explicit, tested adapter.

All 28 module types below belong to the full product specification. M01-M20 form the first public module release; M21-M28 are staged later because their data handling or host behavior needs additional acceptance gates. Staging is not permission to silently omit requested scope. Structure tools (section, row, columns, spacer, divider, group) do not count toward 28.

## Recommended architectural defaults

- Laravel backend, React and TypeScript visual editor, separate lightweight public renderer; supported dependency versions must be recorded and locked after compatibility verification. No framework version is claimed as already installed.
- PostgreSQL relational data, S3-compatible object storage for durable uploads and immutable publication artifacts, Redis/Valkey for jobs/cache. Hosting baseline is Laravel Cloud; provisioned capabilities must be verified.
- Workspace contains brands; brand contains pages, theme, destinations, footer definitions, media and access assignments. Server authorization scopes every object by workspace and brand. IDs never confer permission.
- Default embed is a small loader that inserts an isolated, automatically sized iframe. Plain iframe and standalone page URL are supported. Whole-host overlays/native account popups require approved adapters. No scraping of browser auth tokens, weakening of CSP, or arbitrary host JavaScript execution.
- Preserve stable public page/module IDs across rename, draft edits and publication. Public endpoints return published material only; previews are private, expiring and revocable.
- Editor saves drafts with optimistic concurrency. Publication freezes page, module, footer, destination, theme, media-variant and renderer references into immutable revisions.
- Brand release manifest is immutable; one transactional brand live-release pointer selects the current manifest. Dependency publication builds every affected page/module artifact before a pointer switch. A failed build leaves the previous release live. A footer-only change merges against the latest eligible live manifest under lock and fails on changed dependency inputs. No silent lost updates.
- Shared footer modes: brand_default, selected (footer_id), none. Shared content modes: independent copy or linked reusable module. Footer drafts do not alter live pages. A full page has exactly one CMS footer when enabled and zero for none; module embeds have no automatic footer. Native host footers are outside CMS control.
- A rollback constructs a new immutable release using selected prior snapshots; it never mutates historical releases. Single-page rollback detaches/pins its prior dependency versions until explicitly rejoined. Brand-wide rollback uses a selected prior complete release. UI must show the consequence and affected scope.
- Loader must initialize once per placement and remount on host SPA navigation when its explicit mount reappears. Destroy cleans timers/listeners/iframes. Existing extracted demo code has limited SPA handling; it is reference material, not production loader code.
- Default language English, additional Amharic. Publish validation checks localized required fields; configurable fallback is visible in preview. All instants stored in UTC and edited/displayed with IANA timezone.
- Schema and renderer versions are explicit. Public content is structured validated data; raw arbitrary HTML/JavaScript is not the normal editing workflow. SVGs are sanitized or rasterized; rich text uses an allowed document schema. Remote data connectors use approved endpoints and SSRF protections, without inventing integrations.

## Canonical module catalogue

| ID | Type key | Name | Release |
|---|---|---|---|
| M01 | hero | Hero banner | Core |
| M02 | banner_slider | Banner slider | Core |
| M03 | icon_navigation | Product and icon navigation | Core |
| M04 | promotion_collection | Promotion collection | Core |
| M05 | tournament_showcase | Tournament showcase | Core |
| M06 | game_showcase | Game or provider showcase | Core |
| M07 | payment_actions | Deposit and withdrawal action panel | Core |
| M08 | step_guide | Step-by-step guide | Core |
| M09 | faq | FAQ accordion | Core |
| M10 | rich_text | Text and editorial section | Core |
| M11 | image_gallery | Image gallery | Core |
| M12 | video | Video section | Core |
| M13 | announcement | Announcement strip or ticker | Core |
| M14 | countdown | Countdown campaign | Core |
| M15 | support_panel | Support/contact panel | Core |
| M16 | social_strip | Telegram and social strip | Core |
| M17 | tabs | Tabbed content | Core |
| M18 | comparison_table | Comparison or benefits table | Core |
| M19 | app_download | App/download card | Core |
| M20 | legal | Legal and responsible-gaming section | Core |
| M21 | leaderboard | Leaderboard | Advanced |
| M22 | results_feed | Results or winners list | Advanced |
| M23 | statistics | Statistics panel | Advanced |
| M24 | agent_directory | Agent directory | Advanced |
| M25 | location_directory | Shop/location directory | Advanced |
| M26 | form | Contact or feedback form | Advanced |
| M27 | popup | Popup or drawer campaign | Advanced |
| M28 | sticky_actions | Sticky action bar | Advanced |

## Product defaults to specify, not measured performance claims

Responsive test widths: 320, 360, 390, 430, 768, 1024 and 1440 CSS pixels. Layout decisions follow actual container width. Mobile begins below 768; tablet 768-1023; desktop 1024+. Text height is natural; image ratio and focal point are configurable. WCAG 2.2 AA is the accessibility target, including keyboard alternatives to drag actions.

Brand > page > module design inheritance, explicit overrides, reset to inherited defaults. Primary brand palette is configurable, not hardcoded to Zplay. English and Amharic need readable font fallback and text expansion. Publishing performance, payload budgets, upload limits, RPO/RTO, retention, and analytics policies must be proposed defaults with owners and tests, not invented verified operating facts.

Documentation conventions: use MUST for mandatory acceptance requirements, SHOULD for preferred behavior with recorded exceptions, MAY for optional features. Use exact IDs M01-M28 and stable requirement IDs by domain. Distinguish user requirements, recommended defaults and externally blocked decisions. Examples use reserved .example domains and synthetic non-personal data. All implementation test statuses begin NOT RUN. Root editor owns the master requirement register and source bibliography.

## Deliverable set

Master PDF and editable DOCX, separate Markdown specifications, module catalogue JSON, design token JSON, schemas/examples/API contract, traceability CSV, Codex handoff and milestone prompts, visual wireframes/diagrams, Zplay reference analysis and supplied/extracted reference files, validation report and checksums. Root saves finished outputs to Library and creates the final ZIP.
