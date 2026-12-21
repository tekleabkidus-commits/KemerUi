# 10. Quality assurance and acceptance

## 10.1 What acceptance means

This chapter specifies evidence that the future implementation must produce. Every product test in this package starts as **NOT RUN**. Successful document parsing, JSON-schema validation or a source-file checksum does not establish that the CMS works. The verification report distinguishes those document checks from product tests.

QA-001: A requirement is complete only when its implementation, review evidence and relevant acceptance results are linked in the requirements register. A screenshot alone cannot demonstrate authorization, persistent storage, rollback or a working integration. Demo data must remain visibly identified and excluded from operational totals.

QA-002: Each release must identify the repository commit, dependency lockfiles, migrations, configuration version, renderer version, build artifact and test environment. Tests must run against that exact candidate or a demonstrably identical artifact. Record failed, blocked and skipped cases separately; never convert them to passing results because a screen renders.

The required test layers are contract tests, backend integration tests against PostgreSQL, renderer component tests, browser journeys, accessibility checks, host-embed integration tests and operational restore exercises. Small presentation-only changes can use focused verification; publication, access control, uploads and cross-origin messaging require meaningful failure-path tests.

## 10.2 Test data and environment

Use two isolated workspaces, at least two brands in one workspace, and six initial accounts: Owner, Brand administrator, Editor, Publisher, Viewer and a denied/nonmember user. The Editor cannot publish by default. Test special media or form-inbox capabilities as explicit permission assignments, not additional default roles. Include a disabled staff member, an expired preview link and a removed brand assignment. Keep all personal data synthetic.

Prepare English and Amharic pages with short and long content, missing translations, a text-only layout, a 100-module boundary fixture, nested groups at and beyond the permitted depth, an empty draft, a linked module used on several pages, a pinned historical page, and each footer mode. Include landscape, portrait, square, transparent, small and oversized images; duplicate filenames; corrupt files; an SVG containing disallowed active content; and a video with and without captions.

The embed fixture site must support normal document navigation, SPA route transitions, delayed placement creation, placement removal and reappearance, two independent placements, a narrow container inside a wide desktop viewport, restrictive CSP settings, and a host footer. Use a controlled staging host with explicit authorization. No real player account, payment, bet or withdrawal is required to test content rendering.

## 10.3 Cross-cutting acceptance cases

| Test ID | Scenario and required result |
|---|---|
| T-AUTH-01 | An editor saves a draft but cannot publish through either UI or direct API. The server rejects the unauthorized action. |
| T-AUTH-02 | Substitute another brand or workspace object ID in pages, media, footers, destinations, exports and previews. No data or mutation crosses scope. |
| T-AUTH-03 | Disable a staff account or revoke its brand assignment. Subsequent authenticated operations fail according to the documented session-revocation policy. |
| T-DRAFT-01 | Two editors load one revision. The second stale save produces a conflict with recoverable local edits; it does not overwrite newer work. |
| T-DRAFT-02 | Interrupt autosave, reconnect and retry. Saved, saving, offline, failed and conflict states remain accurate and keyboard accessible. |
| T-DRAFT-03 | Undo, redo, duplicate and reorder modules. Stable IDs remain unique and unpublished changes never appear publicly. |
| T-PUB-01 | Publish a valid page. Public output resolves a complete immutable snapshot with the intended footer, theme, destinations and media variants. |
| T-PUB-02 | Fail one artifact build during a shared-footer publication. The live pointer and all affected live pages remain on the prior complete release. |
| T-PUB-03 | Publish unrelated pages concurrently. Final manifest preserves both valid changes or surfaces a retryable conflict; no silent lost update occurs. |
| T-PUB-04 | Change a dependency after a publish preview. Publication fails the stale-input check and refreshes its impact review. |
| T-PUB-05 | Repeat a publish request with the same idempotency key. One operation is created. Reusing the key with different content is rejected. |
| T-PUB-06 | Roll back one page. Its prior dependency revisions are pinned and clearly shown; other pages retain their current revisions. |
| T-PUB-07 | Roll back a brand release. A new release record points to the selected historical composition; history remains unchanged. |
| T-PUB-08 | A scheduled revision is superseded, arrives late or passes its page-campaign expiry. It cannot silently overwrite newer content or activate an expired page campaign. |
| T-PUB-09 | An evergreen page contains an expired promotion item and follows a shared footer. A footer update succeeds while the item remains hidden/ended; publication or rollback does not reactivate it. |
| T-FOOT-01 | Switch among brand_default, selected and none. A full page renders exactly one selected CMS footer or no CMS footer. |
| T-FOOT-02 | Publish a standard-footer update. Its impact list includes following pages and excludes pinned or unrelated pages; all affected artifacts advance together. |
| T-FOOT-03 | Embed a module independently. It has no automatically appended CMS footer. A pre-existing host footer is not removed. |
| T-SHARE-01 | Edit a linked shared module. Draft impact is visible; publication updates following dependants atomically and preserves independent copies. |
| T-SHARE-02 | Reject cycles, inaccessible references, excessive expansion and nesting beyond depth three. Boundary cases are accepted consistently. |
| T-MEDIA-01 | Check extension, declared MIME, decoded content, dimensions and size. Reject invalid or disallowed uploads before public use. |
| T-MEDIA-02 | Replace an image and change its crop. Existing releases keep their prior media variant; a new publication uses the new variant. |
| T-MEDIA-03 | Delete media referenced by a live or retained revision. The system blocks destructive deletion or follows a documented retirement workflow. |
| T-MEDIA-04 | Upload a sanitized SVG, transparent PNG and animated image. Preview and published output match the declared support policy without executable content. |
| T-LOC-01 | Publish EN and AM content. Required-field validation and the selected fallback policy agree between editor, preview and public page. |
| T-LOC-02 | View long Amharic text, large text and translated buttons. Text is legible and is not cut off by fixed-height containers. |
| T-EMB-01 | Mount a page and a module using the generated loader. Each instance loads once and its size follows its actual container. |
| T-EMB-02 | Remove and recreate the mount during SPA navigation. Old state is cleaned up and the instance mounts again without reloading the whole host. |
| T-EMB-03 | Create two placements of the same public module. IDs, timers, focus, analytics and resize messages remain instance-specific. |
| T-EMB-04 | Send a message from the wrong origin, window, instance or protocol version. The receiver ignores it without navigation or DOM mutation. |
| T-EMB-05 | Open accordions, switch tabs, change locale and finish loading fonts/images. Height updates are bounded and do not create a resize loop. |
| T-EMB-06 | Apply the agreed host CSP and frame policies. Supported embeds work; disallowed hosts receive a clear installation failure instead of bypass behavior. |
| T-EMB-07 | Test external links, internal CMS pages and approved host-action adapters. Deposit and withdrawal map to distinct verified destinations. |
| T-EMB-08 | Loader fails or JavaScript is unavailable. The configured fallback link is usable and does not replace the host application root. |
| T-PRV-01 | Preview an unpublished draft, expire/revoke the link and test anonymous public routes. Private drafts never appear on public endpoints or shared caches. |
| T-PRV-02 | Unpublish or emergency-disable content. Live resolution reflects the tombstone within the documented freshness target; already downloaded content is not claimed to be erased. |
| T-DATA-01 | Disconnect an approved data connector. Last-updated, stale, loading, empty and unavailable states are accurate and never invent results. |
| T-DATA-02 | Feed malformed, oversized or unexpected payloads to a connector. Validation rejects them and protects the public renderer. |
| T-DATA-03 | Create and edit an authorized manual dataset, approve its snapshot and publish a dependent module. Later draft edits do not change that published snapshot; public output contains only its approved projection. |
| T-FORM-01 | Submit a valid form, invalid form, duplicate request and abusive burst. Server validation, rate limits and delivery status behave as specified. |
| T-FORM-02 | Change a form definition and its select options. Existing published forms retain their revision; localized labels submit the same canonical option keys; incompatible presentation overrides are rejected. |
| T-TEMP-01 | Create a template version and copy it into a page draft. The new page owns its copied nodes, validates brand-scoped references and does not mutate the template or become public automatically. |
| T-A11Y-01 | Complete editing, reordering, publishing and public navigation with keyboard only. Focus remains visible and drag has an alternative. |
| T-A11Y-02 | Test headings, names, errors, dialogs, tabs, accordions and status announcements with a screen reader. Decorative images are not announced. |
| T-A11Y-03 | Measure contrast, target size, reduced motion and reflow. Record manual exceptions with owner and remediation date. |
| T-OPS-01 | Kill a worker mid-publication and retry. No partial release appears and jobs remain idempotent. |
| T-OPS-02 | Restore database and objects into an isolated environment. Published references, roles, media and live pointers remain consistent. |
| T-OPS-03 | Roll forward and back a renderer deployment with retained content schemas. Historical publications remain renderable. |
| T-OPS-04 | Exercise object-storage failure, cache failure and failed CDN purge. Status is visible and the previous valid release remains usable where possible. |

## 10.4 Module-level acceptance

QA-003: Every M01-M28 module must have a valid minimum fixture, a representative full fixture, invalid input fixtures and its module-specific acceptance case. The module catalogue defines the fields and expected behavior. Test each supported variant against the common renderer contract, not only the default variant.

For every type, test add/edit/delete, duplicate, content and color editing, inherited-style reset, mobile/tablet/desktop rules, localization, empty/error states, publication, independent embedding and linked-instance behavior where supported. For a non-applicable state, record why it is non-applicable. A popup additionally needs focus restoration and host-boundary tests; a data module additionally needs source authenticity and staleness tests; a form additionally needs privacy and server-validation tests.

The CSV register contains T-M01 through T-M28 so the eight advanced modules cannot disappear between planning and completion. A core release may be explicitly accepted with advanced rows pending. It must not be described as the full 28-module delivery.

## 10.5 Responsive, browser and performance gates

QA-004: Test container widths 320, 360, 390, 430, 768, 1024 and 1440 CSS pixels in portrait and relevant landscape conditions. Also test a 360-pixel iframe inside a 1440-pixel host. Use current supported Chrome/Edge, Firefox, Safari and Android Chrome/iOS Safari versions recorded at implementation time. A desktop responsive emulator does not replace at least one representative physical mobile-device check.

QA-005: Proposed public-page budgets are a compressed loader of at most 20 KiB, renderer JavaScript at most 150 KiB for a typical static page, and critical above-fold media at most 500 KiB. These are engineering targets, subject to measured content and hosting conditions, not current performance results. Lazy-load noncritical media and defer advanced data modules. Keep the editor bundle out of public pages. Set an explicit exception with rationale if a feature exceeds a budget.

The initial performance acceptance target is LCP at or below 2.5 seconds, INP at or below 200 milliseconds and CLS at or below 0.1 at the 75th percentile of eligible field visits after sufficient traffic exists. Before launch, use repeatable lab profiles, identify the host page's contribution and report distributions rather than a single favorable run. These metric thresholds follow the Core Web Vitals guidance; the delivery budgets above are proposed product choices. See source R10.

## 10.6 Definition of done and release evidence

QA-006: The full system is ready for acceptance only when all required module types, authorized back-office actions, persistence, embeds, footer modes, language support, publishing, security controls and operating procedures have evidence. Disabled navigation must explain why an integration is unavailable; a clickable UI with no server behavior is incomplete.

The release evidence bundle must contain the requirement-register export, test results with environment and commit, known-defect list, accessibility findings, screenshots at selected widths, publication/rollback logs, backup-restore report, embed-host compatibility report, installation instructions and a final handoff. Blockers identify an owner and a concrete missing input. Approval of design documentation is separate from approval to deploy a live system.
